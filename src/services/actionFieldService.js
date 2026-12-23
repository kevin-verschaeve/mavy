import { getTursoClient } from '../config/turso';

export const actionFieldService = {
  // Récupérer tous les champs d'une action
  async getByAction(actionId) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: 'SELECT * FROM action_fields WHERE action_id = ? ORDER BY display_order',
        args: [actionId]
      });
      return result.rows;
    } catch (error) {
      console.error('Erreur lors de la récupération des champs:', error);
      throw error;
    }
  },

  // Créer un nouveau champ
  async create(actionId, fieldName, fieldType = 'text', displayOrder = 0, fillOnNext = false) {
    const db = getTursoClient();
    try {
      const result = await db.execute({
        sql: 'INSERT INTO action_fields (action_id, field_name, field_type, display_order, fill_on_next) VALUES (?, ?, ?, ?, ?)',
        args: [actionId, fieldName, fieldType, displayOrder, fillOnNext ? 1 : 0]
      });
      // libsql renvoie un BigInt : non sérialisable dans les params de navigation
      return Number(result.lastInsertRowid);
    } catch (error) {
      console.error('Erreur lors de la création du champ:', error);
      throw error;
    }
  },

  // Mettre à jour un champ
  async update(id, fieldName, fieldType, fillOnNext = false) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: 'UPDATE action_fields SET field_name = ?, field_type = ?, fill_on_next = ? WHERE id = ?',
        args: [fieldName, fieldType, fillOnNext ? 1 : 0, id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour du champ:', error);
      throw error;
    }
  },

  // Supprimer un champ
  async delete(id) {
    const db = getTursoClient();
    try {
      await db.execute({
        sql: 'DELETE FROM action_fields WHERE id = ?',
        args: [id]
      });
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression du champ:', error);
      throw error;
    }
  }
};
