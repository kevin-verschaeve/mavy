import { getTursoClient } from '../config/turso';

export const entryService = {
  // Créer une nouvelle entrée (quand on clique sur un bouton d'action).
  // `createdAt` (format `YYYY-MM-DD`) permet d'antidater une action faite hier :
  // absent, la base applique son défaut `DATE('now')`.
  // `previousEntry` (`{ id, fieldValues }`) complète l'entrée précédente dans la même
  // transaction : l'une ne doit pas être enregistrée sans l'autre.
  async create(actionId, notes = '', fieldValues = null, createdAt = null, previousEntry = null) {
    const db = getTursoClient();
    try {
      // Vérifier que l'action existe
      const actionCheck = await db.execute({
        sql: `
          SELECT a.id FROM actions a
          WHERE a.id = ?
        `,
        args: [actionId]
      });

      if (actionCheck.rows.length === 0) {
        throw new Error('Action non trouvée');
      }

      const fieldValuesJson = fieldValues ? JSON.stringify(fieldValues) : null;
      const insert = createdAt
        ? {
            sql: 'INSERT INTO entries (action_id, notes, field_values, created_at) VALUES (?, ?, ?, ?)',
            args: [actionId, notes, fieldValuesJson, createdAt]
          }
        : {
            sql: 'INSERT INTO entries (action_id, notes, field_values) VALUES (?, ?, ?)',
            args: [actionId, notes, fieldValuesJson]
          };
      const statements = [insert];
      if (previousEntry) {
        statements.push({
          sql: 'UPDATE entries SET field_values = ? WHERE id = ? AND action_id = ?',
          args: [JSON.stringify(previousEntry.fieldValues), previousEntry.id, actionId]
        });
      }
      const [result] = await db.batch(statements, 'write');
      // libsql renvoie un BigInt : non sérialisable dans les params de navigation
      return Number(result.lastInsertRowid);
    } catch (error) {
      console.error('Erreur lors de la création de l\'entrée:', error);
      throw error;
    }
  },

  // Récupérer une page d'entrées d'une action, de la plus récente à la plus
  // ancienne. Une action tenue depuis des années accumule des centaines de
  // lignes : l'écran d'historique les charge par paquets (scroll infini) plutôt
  // que de tout rapatrier à chaque ouverture.
  // `id` départage les entrées de même date, sinon leur ordre relatif varie d'une
  // page à l'autre et une entrée peut être sautée ou dupliquée à la jointure.
  async getByAction(actionId, { limit = 30, offset = 0 } = {}) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT
            e.id,
            e.notes,
            e.field_values,
            e.created_at,
            a.name as action_name,
            a.is_configurable,
            c.name as category_name,
            c.icon as category_icon
          FROM entries e
          JOIN actions a ON e.action_id = a.id
          JOIN categories c ON a.category_id = c.id
          WHERE e.action_id = ?
          ORDER BY e.created_at DESC, e.id DESC
          LIMIT ? OFFSET ?
        `,
        args: [actionId, limit, offset]
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des entrées:', error);
      throw error;
    }
  },

  // Nombre total d'entrées d'une action : l'écran d'historique n'en charge
  // qu'une page, mais affiche le total dans son en-tête.
  async countByAction(actionId) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT COUNT(*) AS total
          FROM entries e
          JOIN actions a ON e.action_id = a.id
          JOIN categories c ON a.category_id = c.id
          WHERE e.action_id = ?
        `,
        args: [actionId]
      });
      return Number(result.rows[0]?.total ?? 0);
    } catch (error) {
      console.error('Erreur lors du comptage des entrées:', error);
      throw error;
    }
  },

  // Mettre à jour une entrée (modification de la date)
  async update(id, newDate) {
    const db = getTursoClient();
    try {
      // Convertir la date en format YYYY-MM-DD
      const dateOnly = newDate.split('T')[0];

      await db.execute({
        sql: `
          UPDATE entries
          SET created_at = ?
          WHERE id = ?
        `,
        args: [dateOnly, id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour de l\'entrée:', error);
      throw error;
    }
  },

  // Mettre à jour les valeurs des champs configurables d'une entrée
  async updateFieldValues(id, fieldValues) {
    const db = getTursoClient();
    try {
      const fieldValuesJson = fieldValues ? JSON.stringify(fieldValues) : null;
      await db.execute({
        sql: `
          UPDATE entries
          SET field_values = ?
          WHERE id = ?
        `,
        args: [fieldValuesJson, id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour des champs:', error);
      throw error;
    }
  },

  // Supprimer une entrée
  async delete(id) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: `
          DELETE FROM entries
          WHERE id = ?
        `,
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'entrée:', error);
      throw error;
    }
  },

  // Récupérer, en une seule requête, la dernière entrée de chaque action d'une
  // catégorie. Remplace la boucle `getLastEntry` par action : chaque appel étant
  // un aller-retour réseau vers Turso, une catégorie de 15 actions coûtait 15
  // latences en série au lieu d'une.
  // Retourne un objet indexé par `action_id`, dans la forme attendue par les
  // cartes : `{ [actionId]: { created_at } | null }`.
  async getLastEntriesByCategory(categoryId) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT
            a.id AS action_id,
            MAX(e.created_at) AS created_at
          FROM actions a
          JOIN categories c ON a.category_id = c.id
          LEFT JOIN entries e ON e.action_id = a.id
          WHERE a.category_id = ?
          GROUP BY a.id
        `,
        args: [categoryId]
      });

      const byAction = {};
      for (const row of result.rows) {
        // `LEFT JOIN` : une action sans entrée remonte avec `created_at` à NULL
        byAction[row.action_id] = row.created_at ? { created_at: row.created_at } : null;
      }
      return byAction;
    } catch (error) {
      console.error('Erreur lors de la récupération des dernières entrées:', error);
      throw error;
    }
  }
};
