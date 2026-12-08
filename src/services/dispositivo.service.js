
const conec = require('../database/mysql-connection');
const { currentDate, currentTime } = require('../tools/Tools');

class DispositivoService {

    constructor() {

    }

    async id() {
        const result = await conec.query(`
            SELECT IFNULL(MAX(idDispositivo), 0) + 1 AS id
            FROM dispositivo
        `);

        return result[0].id;
    }

    async getByType(req) {
        const { idTipoDispositivo } = req.params;

        const result = await conec.query(`
        SELECT 
            *
        FROM 
            dispositivo
        WHERE 
            idTipoDispositivo = ?
        LIMIT 1`, [
            idTipoDispositivo
        ]);

        return result[0];
    }

    async save(req) {
        let connection = null;

        try {
            connection = await conec.beginTransaction();

            const {
                idTipoDispositivo,
                nombre,
                configuracion,
                idUsuario
            } = req.body;

            const date = currentDate();
            const time = currentTime();

            // Busca si ya existe una configuración para este tipo
            const dispositivo = await conec.execute(connection, `
            SELECT 
                idDispositivo
            FROM 
                dispositivo
            WHERE 
                idTipoDispositivo = ?
            LIMIT 1`, [
                idTipoDispositivo
            ]);

            if (dispositivo.length > 0) {
                // Actualiza la configuración existente
                await conec.execute(connection, `
                UPDATE dispositivo SET
                    nombre = ?,
                    configuracion = ?,
                    fecha = ?,
                    hora = ?,
                    idUsuario = ?
                WHERE idDispositivo = ?`, [
                    nombre,
                    configuracion,
                    date,
                    time,
                    idUsuario,
                    dispositivo[0].idDispositivo
                ]);
            } else {
                // Registra una nueva configuración
                await conec.execute(connection, `
                INSERT INTO dispositivo (
                    idTipoDispositivo,
                    nombre,
                    configuracion,
                    fecha,
                    hora,
                    idUsuario
                ) VALUES (?, ?, ?, ?, ?, ?)`, [
                    idTipoDispositivo,
                    nombre,
                    configuracion,
                    date,
                    time,
                    idUsuario
                ]);
            }

            await conec.commit(connection);

            return "Configuración guardada correctamente";

        } catch (error) {
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }

    // async add(req) {
    //     let connection = null;

    //     try {
    //         connection = await conec.beginTransaction();

    //         const date = currentDate();
    //         const time = currentTime();

    //         const {
    //             idTipoDispositivo,
    //             nombre,
    //             configuracion,
    //             idUsuario
    //         } = req.body;

    //         await conec.execute(connection, `
    //         INSERT INTO dispositivo(
    //             idTipoDispositivo,
    //             nombre,
    //             configuracion,
    //             fecha,
    //             hora,
    //             idUsuario
    //         ) VALUES(?,?,?,?,?,?)`, [
    //             idTipoDispositivo,
    //             nombre,
    //             configuracion,
    //             date,
    //             time,
    //             idUsuario
    //         ]);

    //         await conec.commit(connection);

    //         return "Se registró correctamente";
    //     } catch (error) {
    //         if (connection != null) {
    //             await conec.rollback(connection);
    //         }

    //         throw error;
    //     }
    // }

    // async update(req) {
    //     let connection = null;

    //     try {
    //         connection = await conec.beginTransaction();

    //         const {
    //             idDispositivo,
    //             nombre,
    //             configuracion
    //         } = req.body;

    //         await conec.execute(connection, `
    //         UPDATE 
    //             dispositivo 
    //         SET
    //             nombre = ?,
    //             configuracion = ?
    //         WHERE 
    //             idDispositivo = ?`, [
    //             nombre,
    //             configuracion,
    //             idDispositivo
    //         ]);

    //         await conec.commit(connection);

    //         return "Se actualizó correctamente";
    //     } catch (error) {
    //         if (connection != null) {
    //             await conec.rollback(connection);
    //         }

    //         throw error;
    //     }
    // }

}

module.exports = new DispositivoService();
