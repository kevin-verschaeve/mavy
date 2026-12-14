import { getTursoClient } from '../config/turso';
import { entrySatisfiesReminderDate } from '../utils/dateUtils';

export const actionService = {
  // Récupérer les actions actives d'une catégorie (les archivées sont exclues)
  async getByCategory(categoryId) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT a.* FROM actions a
          JOIN categories c ON a.category_id = c.id
          WHERE a.category_id = ? AND a.archived_at IS NULL
          ORDER BY a.name
        `,
        args: [categoryId]
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des actions:', error);
      throw error;
    }
  },

  // Récupérer, en une seule requête, toutes les actions à rappel
  // avec leur dernière entrée. Sert à planifier les notifications sans parcourir
  // catégorie par catégorie (cf. le N+1 de `getByCategory` + `getLastEntry`).
  // Chaque ligne porte aussi le nom de la catégorie, pour le corps de la notif.
  // Les actions archivées, ou dont la catégorie l'est, n'ont pas de rappel : elles
  // sortent de la planification et y reviennent d'elles-mêmes à la restauration.
  async getAllWithReminders() {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT
            a.id,
            a.name,
            a.category_id,
            a.reminder_interval_days,
            a.reminder_warn_days,
            a.reminder_date,
            c.name AS category_name,
            MAX(e.created_at) AS last_entry_at
          FROM actions a
          JOIN categories c ON a.category_id = c.id
          LEFT JOIN entries e ON e.action_id = a.id
          WHERE (a.reminder_date IS NOT NULL OR a.reminder_interval_days IS NOT NULL)
            AND a.archived_at IS NULL
            AND c.archived_at IS NULL
          GROUP BY a.id
          ORDER BY a.name
        `
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des rappels:', error);
      throw error;
    }
  },

  // Récupérer, en une seule requête, les actions favorites avec leur catégorie
  // et leur dernière entrée. Sert à l'accueil et au widget Android.
  // Un favori archivé garde son `is_favorite` : il réapparaît à la restauration.
  async getFavorites() {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT
            a.id,
            a.name,
            a.category_id,
            a.is_configurable,
            a.is_favorite,
            a.reminder_interval_days,
            a.reminder_warn_days,
            a.reminder_date,
            c.name AS category_name,
            c.icon AS category_icon,
            MAX(e.created_at) AS last_entry_at
          FROM actions a
          JOIN categories c ON a.category_id = c.id
          LEFT JOIN entries e ON e.action_id = a.id
          WHERE a.is_favorite = 1
            AND a.archived_at IS NULL
            AND c.archived_at IS NULL
          GROUP BY a.id
          ORDER BY a.favorite_order, a.name
        `
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des favoris:', error);
      throw error;
    }
  },

  // Ajouter ou retirer une action des favoris. Un nouveau favori passe en fin de liste.
  async setFavorite(id, isFavorite) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: isFavorite
          ? `UPDATE actions
             SET is_favorite = 1,
                 favorite_order = (SELECT COALESCE(MAX(favorite_order), 0) + 1 FROM actions)
             WHERE id = ?`
          : 'UPDATE actions SET is_favorite = 0, favorite_order = NULL WHERE id = ?',
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour du favori:', error);
      throw error;
    }
  },

  // Créer une nouvelle action
  async create(categoryId, name, isConfigurable = false, reminderIntervalDays = null, reminderWarnDays = null, reminderDate = null) {
    const db = getTursoClient();
    try {
      // Vérifier que la catégorie existe
      const categoryCheck = await db.execute({
        sql: 'SELECT id FROM categories WHERE id = ?',
        args: [categoryId]
      });

      if (categoryCheck.rows.length === 0) {
        throw new Error('Catégorie non trouvée');
      }

      // Les deux modes de rappel sont exclusifs : une date fixe annule l'intervalle
      const intervalDays = reminderDate ? null : reminderIntervalDays;

      const result = await db.execute({
        sql: 'INSERT INTO actions (category_id, name, is_configurable, reminder_interval_days, reminder_warn_days, reminder_date) VALUES (?, ?, ?, ?, ?, ?)',
        args: [categoryId, name, isConfigurable ? 1 : 0, intervalDays, reminderWarnDays, reminderDate]
      });
      // libsql renvoie un BigInt : non sérialisable dans les params de navigation
      return Number(result.lastInsertRowid);
    } catch (error) {
      console.error('Erreur lors de la création de l\'action:', error);
      throw error;
    }
  },

  // Récupérer une action par ID
  async getById(id) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT a.* FROM actions a
          WHERE a.id = ?
        `,
        args: [id]
      });
      return result.rows[0] || null;
    } catch (error) {
      console.error('Erreur lors de la récupération de l\'action:', error);
      throw error;
    }
  },

  // Mettre à jour une action
  async update(id, name) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: `
          UPDATE actions
          SET name = ?
          WHERE id = ?
        `,
        args: [name, id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour de l\'action:', error);
      throw error;
    }
  },

  // Mettre à jour le rappel d'une action (périodique ou date fixe, jamais les deux)
  async updateReminder(id, intervalDays, warnDays, reminderDate = null) {
    const db = getTursoClient();
    try {
      // Les deux modes de rappel sont exclusifs : une date fixe annule l'intervalle
      const finalIntervalDays = reminderDate ? null : intervalDays;

      await db.execute({
        sql: `
          UPDATE actions
          SET reminder_interval_days = ?, reminder_warn_days = ?, reminder_date = ?
          WHERE id = ?
        `,
        args: [finalIntervalDays, warnDays, reminderDate, id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour du rappel:', error);
      throw error;
    }
  },

  // À appeler après chaque nouvelle entrée : un rappel à date fixe est un one-shot,
  // consommé dès qu'une entrée tombe dans la fenêtre d'alerte (faire l'action en
  // avance doit éteindre le rappel). Sans effet sur les rappels périodiques.
  async consumeReminderDate(action, entryDate = new Date()) {
    if (!action?.reminder_date) return false;

    if (!entrySatisfiesReminderDate(action.reminder_date, entryDate, action.reminder_warn_days)) {
      return false;
    }

    await this.clearReminderDate(action.id);
    return true;
  },

  // Consommer un rappel à date fixe : one-shot, effacé dès qu'une entrée le satisfait.
  // L'effacement est définitif : `reminder_date` est mis à NULL, donc ramener plus tard
  // une entrée à une date antérieure ne ressuscite pas le rappel. Choix assumé — le
  // rendre réversible demanderait de conserver la date et d'ajouter un flag `consumed`.
  async clearReminderDate(id) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: `
          UPDATE actions
          SET reminder_date = NULL, reminder_warn_days = NULL
          WHERE id = ?
        `,
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression du rappel à date fixe:', error);
      throw error;
    }
  },

  // Récupérer les actions archivées individuellement, toutes catégories confondues.
  // Celles d'une catégorie archivée n'y figurent pas : elles se consultent et se
  // restaurent avec leur catégorie.
  async getArchived() {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT
            a.*,
            c.name AS category_name,
            c.icon AS category_icon,
            COUNT(e.id) AS entry_count,
            MAX(e.created_at) AS last_entry_at
          FROM actions a
          JOIN categories c ON a.category_id = c.id
          LEFT JOIN entries e ON e.action_id = a.id
          WHERE a.archived_at IS NOT NULL
            AND c.archived_at IS NULL
          GROUP BY a.id
          ORDER BY a.archived_at DESC, a.name
        `
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des actions archivées:', error);
      throw error;
    }
  },

  // Archiver une action : elle quitte la catégorie, les favoris, le widget et les
  // rappels, mais garde ses entrées et ses réglages.
  async archive(id) {
    return this.setArchived(id, true);
  },

  async restore(id) {
    return this.setArchived(id, false);
  },

  async setArchived(id, archived) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: archived
          ? "UPDATE actions SET archived_at = DATE('now') WHERE id = ?"
          : 'UPDATE actions SET archived_at = NULL WHERE id = ?',
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de l\'archivage de l\'action:', error);
      throw error;
    }
  },

  // Supprimer une action, avec ses entrées et ses champs.
  // `entries.action_id` référence `actions(id)` sans ON DELETE CASCADE : avec
  // les clés étrangères actives, supprimer une action qui a des entrées échoue.
  // On supprime donc les dépendances d'abord, dans une seule transaction pour
  // ne jamais laisser une action à moitié supprimée.
  async delete(id) {
    const db = getTursoClient();
    try {
      await db.batch([
        { sql: 'DELETE FROM entries WHERE action_id = ?', args: [id] },
        { sql: 'DELETE FROM action_fields WHERE action_id = ?', args: [id] },
        { sql: 'DELETE FROM actions WHERE id = ?', args: [id] },
      ], 'write');
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'action:', error);
      throw error;
    }
  }
};
