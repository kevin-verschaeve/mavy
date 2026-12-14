import { getTursoClient } from '../config/turso';

// La colonne `categories.user_id` (NOT NULL) date de l'époque des profils.
// L'app n'en a plus, mais la base garde la colonne : les nouvelles catégories
// sont rattachées à l'utilisateur 1, et la lecture ne filtre plus dessus.
const DEFAULT_USER_ID = 1;

export const categoryService = {
  // Récupérer les catégories actives (les archivées sont exclues)
  async getAll() {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: 'SELECT * FROM categories WHERE archived_at IS NULL ORDER BY name'
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des catégories:', error);
      throw error;
    }
  },

  // Créer une nouvelle catégorie
  async create(name, icon = null, color = null) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: 'INSERT INTO categories (user_id, name, icon, color) VALUES (?, ?, ?, ?)',
        args: [DEFAULT_USER_ID, name, icon, color]
      });
      // libsql renvoie un BigInt : non sérialisable dans les params de navigation
      return Number(result.lastInsertRowid);
    } catch (error) {
      console.error('Erreur lors de la création de la catégorie:', error);
      throw error;
    }
  },

  // Mettre à jour une catégorie
  async update(id, name, icon = undefined) {
    const db = getTursoClient();
    try {
      if (icon !== undefined) {
        await db.execute({
          sql: 'UPDATE categories SET name = ?, icon = ? WHERE id = ?',
          args: [name, icon, id]
        });
      } else {
        await db.execute({
          sql: 'UPDATE categories SET name = ? WHERE id = ?',
          args: [name, id]
        });
      }
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la catégorie:', error);
      throw error;
    }
  },

  // Récupérer les catégories archivées, avec leur nombre d'actions
  async getArchived() {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: `
          SELECT c.*, COUNT(a.id) AS action_count
          FROM categories c
          LEFT JOIN actions a ON a.category_id = c.id
          WHERE c.archived_at IS NOT NULL
          GROUP BY c.id
          ORDER BY c.archived_at DESC, c.name
        `
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des catégories archivées:', error);
      throw error;
    }
  },

  // Archiver une catégorie. Ses actions sont archivées implicitement : toutes les
  // requêtes d'usage courant (favoris, rappels) filtrent sur la catégorie aussi.
  // On ne touche pas à `actions.archived_at` : restaurer la catégorie rend ses
  // actions telles qu'elles étaient, celles archivées à part le restant.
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
          ? "UPDATE categories SET archived_at = DATE('now') WHERE id = ?"
          : 'UPDATE categories SET archived_at = NULL WHERE id = ?',
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de l\'archivage de la catégorie:', error);
      throw error;
    }
  },

  // Supprimer une catégorie
  async delete(id) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: 'DELETE FROM categories WHERE id = ?',
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression de la catégorie:', error);
      throw error;
    }
  }
};
