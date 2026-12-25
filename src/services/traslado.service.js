const { currentDate, currentTime, generateAlphanumericCode, generateNumericCode, renderTemplate } = require('../tools/Tools');
const conec = require('../database/mysql-connection');
const firebaseService = require('../common/fire-base');
const { ClientError } = require('../tools/Error');
const { default: axios } = require('axios');
const { cssUrl, logoUrl } = require('../common/constants/paths.constants');
const { TIPO_KARDEX, MOTIVO_KARDEX } = require('../common/constants/kardex.constants');

class Traslado {

    async list(req) {

        const result = await conec.procedureAll(`CALL Listar_Traslado(?,?,?,?,?,?,?,?)`, [
            parseInt(req.query.opcion),
            req.query.buscar,
            req.query.idSucursal,
            req.query.idTipoTraslado,
            req.query.fechaInicio,
            req.query.fechaFinal,
            parseInt(req.query.posicionPagina),
            parseInt(req.query.filasPorPagina)
        ])

        const resultLista = await Promise.all(result[0].map(async function (item, index) {
            const guiaRemision = await conec.query(`
            SELECT 
                COUNT(*) AS total
            FROM 
                guiaRemision as gui 
            WHERE 
                gui.idTraslado = ?`, [
                item.idTraslado
            ]);

            return {
                ...item,
                guiaRemision: guiaRemision.length > 0 ? guiaRemision[0].total : 0,
                id: (index + 1) + parseInt(req.query.posicionPagina)
            }
        }));

        return { "result": resultLista, "total": Number(result[1]?.[0]?.Total ?? 0)};
    }

    async detail(req) {
        const traslado = await conec.query(`
        SELECT 
            a.idTraslado,
            DATE_FORMAT(a.fecha, '%d/%m/%Y') AS fecha,
            a.hora,

            c.nombre AS comprobante,
            a.serie,
            a.numeracion,

            a.observacion,
            tt.nombre AS tipo,
            mt.nombre AS motivo,
            so.nombre AS sucursalOrigen,
            alo.nombre AS almacenOrigen,
            ald.nombre AS almacenDestino,
            COALESCE(sd.nombre, '') AS sucursalDestino,
            a.estado,
            CONCAT(u.nombres, ', ', u.apellidos) AS usuarioNombre
        FROM 
            traslado AS a
        INNER JOIN 
            comprobante AS c ON c.idComprobante = a.idComprobante
        INNER JOIN 
            tipoTraslado AS tt ON tt.idTipoTraslado = a.idTipoTraslado
        INNER JOIN 
            motivoTraslado AS mt ON mt.idMotivoTraslado = a.idMotivoTraslado
        INNER JOIN 
            usuario AS u ON u.idUsuario = a.idUsuario
        INNER JOIN
            sucursal AS so ON so.idSucursal = a.idSucursalOrigen
        INNER JOIN 
            almacen AS alo ON alo.idAlmacen = a.idAlmacenOrigen
        INNER JOIN 
            almacen AS ald ON ald.idAlmacen = a.idAlmacenDestino
        LEFT JOIN 
            sucursal AS sd ON sd.idSucursal = a.idSucursalDestino
        WHERE 
            a.idTraslado = ?`, [
            req.query.idTraslado,
        ]);

        const detalles = await conec.query(`
        SELECT 
            p.codigo,
            p.nombre as producto,
            p.imagen,
            aj.cantidad,
            m.nombre as medida,
            c.nombre as categoria
        FROM 
            trasladoDetalle as aj
        INNER JOIN 
            producto as p on p.idProducto = aj.idProducto
        INNER JOIN 
            medida as m on m.idMedida = p.idMedida
        INNER JOIN 
            categoria as c on c.idCategoria = p.idCategoria
        WHERE 
            aj.idTraslado = ?`, [
            req.query.idTraslado,
        ]);

        const listaDetalles = detalles.map((item, index) => {
            return {
                ...item,
                imagen: firebaseService.getUrl(item.imagen),
                id: index + 1,
            }
        });

        return { cabecera: traslado[0], detalles: listaDetalles };
    }

    async create(req) {
        let connection = null;
        try {
            // Inicia una transacción de la base de datos
            connection = await conec.beginTransaction();

            // Extrae los datos relevantes de la solicitud
            const {
                idComprobante,
                idTipoTraslado,
                idMotivoTraslado,
                idSucursalOrigen,
                idAlmacenOrigen,
                idSucursalDestino,
                idAlmacenDestino,
                observacion,
                idUsuario,
                detalles
            } = req.body;

            // Obtener fechas actuales
            const date = currentDate();
            const time = currentTime();

            // Genera un nuevo código alfanumérico para el traslado
            const result = await conec.execute(connection, 'SELECT idTraslado FROM traslado');
            const idTraslado = generateAlphanumericCode("TL0001", result, 'idTraslado');

            // Obtener la serie y numeración del comprobante.
            const comprobante = await conec.execute(connection, `
            SELECT 
                serie,
                numeracion 
            FROM 
                comprobante 
            WHERE 
                idComprobante  = ?`, [
                idComprobante
            ]);

            const cobros = await conec.execute(connection, `
            SELECT 
                numeracion  
            FROM 
                cobro 
            WHERE 
                idComprobante = ?`, [
                idComprobante
            ]);

            const numeracion = generateNumericCode(comprobante[0].numeracion, cobros, "numeracion");

            // Inserta un nuevo registro en la tabla traslado
            await conec.execute(connection, `
            INSERT INTO traslado(
                idTraslado,
                idComprobante,
                idTipoTraslado,
                idMotivoTraslado,
                idSucursalOrigen,
                idAlmacenOrigen,
                idSucursalDestino,
                idAlmacenDestino,
                serie,
                numeracion,
                observacion,
                fecha,
                hora,
                idUsuario
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
                idTraslado,
                idComprobante,
                idTipoTraslado,
                idMotivoTraslado,
                idSucursalOrigen,
                idAlmacenOrigen,
                idSucursalDestino,
                idAlmacenDestino,
                comprobante[0].serie,
                numeracion,
                observacion,
                date,
                time,
                idUsuario
            ]);

            // Obtiene el último código numérico para trasladoDetalle
            const resultTrasladoDetalle = await conec.execute(connection, 'SELECT idTrasladoDetalle FROM trasladoDetalle');
            let idTrasladoDetalle = generateNumericCode(1, resultTrasladoDetalle, 'idTrasladoDetalle');

            // Obtiene el último código numérico para kardex
            const resultKardex = await conec.execute(connection, 'SELECT idKardex FROM kardex');
            let idKardex = 0;

            if (resultKardex.length != 0) {
                const quitarValor = resultKardex.map(item => parseInt(item.idKardex.replace("KD", '')));
                idKardex = Math.max(...quitarValor);
            }

            // Itera sobre los detalles de traslado proporcionados en la solicitud
            for (const detalle of detalles) {
                const cantidad = Number(detalle.cantidad);

                // Inserta un nuevo registro en la tabla trasladoDetalle
                await conec.execute(connection, `
                INSERT INTO trasladoDetalle(
                    idTrasladoDetalle,
                    idTraslado,
                    idProducto,
                    cantidad
                ) VALUES(?,?,?,?)`, [
                    idTrasladoDetalle,
                    idTraslado,
                    detalle.idProducto,
                    cantidad
                ]);

                // Incrementa el código numérico
                idTrasladoDetalle++;

                // Obtiene el inventario del producto en el almacén de origen
                const inventarioOrigen = await conec.execute(connection, `
                SELECT 
                    idInventario 
                FROM 
                    inventario 
                WHERE 
                    idProducto = ? AND idAlmacen = ?`, [
                    detalle.idProducto,
                    idAlmacenOrigen,
                ]);

                // Obtiene el inventario del producto en el almacén de destino
                const inventarioDestino = await conec.execute(connection, `
                SELECT 
                    idInventario 
                FROM 
                    inventario 
                WHERE 
                    idProducto = ? AND idAlmacen = ?`, [
                    detalle.idProducto,
                    idAlmacenDestino,
                ]);

                // Actualiza el inventario en el almacén de origen
                await conec.execute(connection, `
                UPDATE 
                    inventario 
                SET 
                    cantidad = cantidad - ?
                WHERE 
                    idInventario = ?`, [
                    cantidad,
                    inventarioOrigen[0].idInventario
                ]);

                // Actualiza el inventario en el almacén de destino
                await conec.execute(connection, `
                UPDATE 
                    inventario 
                SET 
                    cantidad = cantidad + ?
                WHERE 
                    idInventario = ?`, [
                    cantidad,
                    inventarioDestino[0].idInventario
                ]);

                // Obtiene el costo del producto
                const producto = await conec.execute(connection, `
                SELECT 
                    costo 
                FROM 
                    producto 
                WHERE 
                    idProducto = ?`, [
                    detalle.idProducto,
                ]);


                // Inserta registros en la tabla kardex para la salida del almacén de origen
                await conec.execute(connection, `
                INSERT INTO kardex(
                    idKardex,
                    idProducto,
                    idTipoKardex,
                    idMotivoKardex,
                    idTraslado,
                    detalle,
                    cantidad,
                    costo,
                    idAlmacen,
                    idInventario,
                    fecha,
                    hora,
                    idUsuario
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
                    `KD${String(idKardex += 1).padStart(4, '0')}`,
                    detalle.idProducto,
                    TIPO_KARDEX.SALIDA,
                    MOTIVO_KARDEX.AJUSTE,
                    idTraslado,
                    'SALIDA POR TRASLADO',
                    cantidad,
                    producto[0].costo,
                    idAlmacenOrigen,
                    inventarioOrigen[0].idInventario,
                    date,
                    time,
                    idUsuario
                ]);

                // Inserta registros en la tabla kardex para la entrada en el almacén de destino
                await conec.execute(connection, `
                INSERT INTO kardex(
                    idKardex,
                    idProducto,
                    idTipoKardex,
                    idMotivoKardex,
                    idTraslado,
                    detalle,
                    cantidad,
                    costo,
                    idAlmacen,
                    idInventario,
                    fecha,
                    hora,
                    idUsuario
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
                    `KD${String(idKardex += 1).padStart(4, '0')}`,
                    detalle.idProducto,
                    TIPO_KARDEX.INGRESO,
                    MOTIVO_KARDEX.AJUSTE,
                    idTraslado,
                    'INGRESO POR TRASLADO',
                    cantidad,
                    producto[0].costo,
                    idAlmacenDestino,
                    inventarioDestino[0].idInventario,
                    date,
                    time,
                    idUsuario
                ]);
            }

            // Realiza un rollback para confirmar la operación y devuelve un mensaje de éxito
            await conec.commit(connection);
            return "Se registró correctamente el traslado.";
        } catch (error) {
            // Manejo de errores: Si hay un error, realiza un rollback y devuelve un mensaje de error
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }

    async cancel(req) {
        let connection = null;
        try {
            // Inicia una transacción de la base de datos
            connection = await conec.beginTransaction();

            // Fecha y hora
            const date = currentDate();
            const time = currentTime();

            // Obtiene información del traslado con el ID proporcionado
            const traslado = await conec.execute(connection, `
            SELECT 
                idTraslado,
                idAlmacenOrigen,
                idAlmacenDestino,
                estado 
            FROM 
                traslado 
            WHERE 
                idTraslado = ?`, [
                req.query.idTraslado,
            ])

            // Verifica si el traslado existe
            if (traslado.length === 0) {
                throw new ClientError("El traslado no existe, verifique el código o actualiza la lista.");
            }

            // Verifica si el traslado ya se encuentra cancelado
            if (traslado[0].estado === 0) {
                throw new ClientError("El traslado ya se encuentra con estado cancelado.");
            }

            // Actualiza el estado del traslado a cancelado
            await conec.execute(connection, `
            UPDATE 
                traslado 
            SET 
                estado = 0 
            WHERE 
                idTraslado = ?`, [
                req.query.idTraslado,
            ])

            // Obtiene los detalles del traslado
            const trasladoDetalle = await conec.execute(connection, `
            SELECT 
                idProducto,
                cantidad 
            FROM 
                trasladoDetalle 
            WHERE 
                idTraslado = ?`, [
                req.query.idTraslado,
            ])

            // Obtiene el último código numérico para kardex
            const resultKardex = await conec.execute(connection, `
            SELECT 
                idKardex 
            FROM 
                kardex`);
            let idKardex = 0;

            if (resultKardex.length != 0) {
                const quitarValor = resultKardex.map(item => parseInt(item.idKardex.replace("KD", '')));
                idKardex = Math.max(...quitarValor);
            }

            // Itera sobre los detalles del traslado para realizar las operaciones necesarias
            for (const item of trasladoDetalle) {
                const kardexes = await conec.execute(connection, `
                SELECT 
                    k.idProducto, 
                    k.idTipoKardex,
                    k.cantidad, 
                    k.costo, 
                    k.idAlmacen, 
                    k.idInventario
                FROM 
                    kardex AS k
                INNER JOIN 
                    inventario AS iv ON iv.idInventario = k.idInventario
                INNER JOIN 
                    producto AS p ON p.idProducto = iv.idProducto
                WHERE 
                    k.idTraslado = ? AND p.idProducto = ?`, [
                    req.query.idTraslado,
                    item.idProducto,
                ]);

                for (const kardex of kardexes) {
                    if (kardex.idTipoKardex === TIPO_KARDEX.INGRESO) {

                        // Actualiza el inventario en el almacén de destino (reversa de operaciones)
                        await conec.execute(connection, `
                        UPDATE 
                            inventario 
                        SET 
                            cantidad = cantidad - ?
                        WHERE 
                            idInventario = ?`, [
                            kardex.cantidad,
                            kardex.idInventario
                        ]);

                        // Inserta registros en la tabla kardex para la anulación del ingreso en el almacén de destino
                        await conec.execute(connection, `
                        INSERT INTO kardex(
                            idKardex,
                            idProducto,
                            idTipoKardex,
                            idMotivoKardex,
                            idTraslado,
                            detalle,
                            cantidad,
                            costo,
                            idAlmacen,
                            idInventario,
                            fecha,
                            hora,
                            idUsuario
                        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
                            `KD${String(idKardex += 1).padStart(4, '0')}`,
                            item.idProducto,
                            TIPO_KARDEX.SALIDA,
                            MOTIVO_KARDEX.AJUSTE,
                            req.query.idTraslado,
                            'ANULAR INGRESO POR TRASLADO',
                            kardex.cantidad,
                            kardex.costo,
                            kardex.idAlmacen,
                            kardex.idInventario,
                            date,
                            time,
                            req.query.idUsuario
                        ]);
                    } else {
                        // Actualiza el inventario en el almacén de origen (reversa de operaciones)
                        await conec.execute(connection, `
                        UPDATE 
                            inventario 
                        SET 
                            cantidad = cantidad + ?
                        WHERE 
                            idInventario = ?`, [
                            kardex.cantidad,
                            kardex.idInventario
                        ]);

                        // Inserta registros en la tabla kardex para la anulación de la salida del almacén de origen
                        await conec.execute(connection, `
                        INSERT INTO kardex(
                            idKardex,
                            idProducto,
                            idTipoKardex,
                            idMotivoKardex,
                            idTraslado,
                            detalle,
                            cantidad,
                            costo,
                            idAlmacen,
                            idInventario,
                            fecha,
                            hora,
                            idUsuario
                        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
                            `KD${String(idKardex += 1).padStart(4, '0')}`,
                            item.idProducto,
                            TIPO_KARDEX.INGRESO,
                            MOTIVO_KARDEX.AJUSTE,
                            req.query.idTraslado,
                            'ANULAR SALIDA POR TRASLADO',
                            kardex.cantidad,
                            kardex.costo,
                            kardex.idAlmacen,
                            kardex.idInventario,
                            date,
                            time,
                            req.query.idUsuario
                        ]);
                    }
                }
            }

            // Realiza un rollback para confirmar la operación y devuelve un mensaje de éxito
            await conec.commit(connection);
            return "Se anuló el traslado correctamente.";
        } catch (error) {
            // Manejo de errores: Si hay un error, realiza un rollback y devuelve un mensaje de error
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }

    async pdf(req) {
        const { idTraslado, size } = req.params;

        const empresa = await conec.query(`
        SELECT
            documento,
            razonSocial,
            nombreEmpresa,
            paginaWeb,
            rutaLogo
        FROM 
            empresa`);

        if (empresa.length === 0) {
            throw new ClientError("No se pudo obtener datos de empresa, vuelve a recargar la vista.");
        }

        const sucursal = await conec.query(`
        SELECT 
            s.nombre,
            s.telefono,
            s.celular,
            s.email,
            s.direccion,

            ub.departamento,
            ub.provincia,
            ub.distrito
        FROM 
            sucursal AS s
        INNER JOIN
            ubigeo AS ub ON ub.idUbigeo = s.idUbigeo
        WHERE 
            s.principal = 1`);

        if (sucursal.length === 0) {
            throw new ClientError("No se pudo obtener datos del sucursal, vuelve a recargar la vista.")
        }

        const traslado = await conec.query(`
        SELECT 
            a.idTraslado,
            DATE_FORMAT(a.fecha, '%d/%m/%Y') AS fecha,
            a.hora,
            a.observacion,
            tt.nombre AS tipo,
            mt.nombre AS motivo,

            c.nombre AS comprobante,
            a.serie,
            a.numeracion,

            so.nombre AS sucursalOrigen,
            alo.nombre AS almacenOrigen,

            IFNULL(sd.nombre, '') AS sucursalDestino,
            ald.nombre AS almacenDestino,
            a.observacion
        FROM 
            traslado AS a
        INNER JOIN 
            comprobante AS c ON c.idComprobante = a.idComprobante
        INNER JOIN 
            tipoTraslado AS tt ON tt.idTipoTraslado = a.idTipoTraslado
        INNER JOIN 
            motivoTraslado AS mt ON mt.idMotivoTraslado = a.idMotivoTraslado
        INNER JOIN
            sucursal AS so ON so.idSucursal = a.idSucursalOrigen
        INNER JOIN 
            almacen AS alo ON alo.idAlmacen = a.idAlmacenOrigen
        INNER JOIN 
            almacen AS ald ON ald.idAlmacen = a.idAlmacenDestino
        LEFT JOIN 
            sucursal AS sd ON sd.idSucursal = a.idSucursalDestino
        WHERE 
            a.idTraslado = ?`, [
            idTraslado,
        ]);

        if (traslado.length === 0) {
            throw new ClientError("No se pudo obtener datos del traslado, vuelve a recarga la vista.")
        }

        const detalles = await conec.query(`
        SELECT 
            ROW_NUMBER() OVER (ORDER BY td.idTrasladoDetalle ASC) AS id,
            p.codigo,
            p.nombre,
            p.imagen,
            td.cantidad,
            m.nombre as medidda,
            c.nombre as categoria
        FROM 
            trasladoDetalle as td
        INNER JOIN 
            producto as p on p.idProducto = td.idProducto
        INNER JOIN 
            medida as m on m.idMedida = p.idMedida
        INNER JOIN 
            categoria as c on c.idCategoria = p.idCategoria
        WHERE 
            td.idTraslado = ?`, [
            idTraslado,
        ]);

        if (detalles.length === 0) {
            throw new ClientError("No se pudo obtener datos del detalle de traslado, vuelve a recarga la vista.")
        }

        const title = 'Traslado';

        const template = size === 'A4' ? 'traslado/a4' : 'traslado/ticket';

        const html = await renderTemplate(template, {
            style: cssUrl,
            icon: logoUrl,
            title: title,
            empresa: {
                ...empresa[0],
                rutaLogo: firebaseService.getUrl(empresa[0].rutaLogo),
            },
            sucursal: {
                ...sucursal[0],
                ubigeo: {
                    departamento: sucursal[0].departamento,
                    provincia: sucursal[0].provincia,
                    distrito: sucursal[0].distrito
                }
            },
            traslado: traslado[0],
            detalles: detalles,

        });

        const options = {
            method: 'POST',
            url: `${process.env.APP_PDF}/html-to-pdf`,
            headers: {
                'Content-Type': 'application/json',
            },
            data: {
                title: title,
                htmlContent: html,
                paper: {
                    paperType: size,
                    width: 0,
                    height: 0,
                },
                outputType: 'pdf'
            },
            timeout: 60000,
            responseType: 'arraybuffer'
        };

        const response = await axios.request(options);
        return response;
    }

    async filter(req) {
        const { filter, idSucursal } = req.params;

        const result = await conec.query(`
        SELECT 
            a.idTraslado,
            
            c.idComprobante,
            c.nombre AS nombreComprobante,
            a.serie,
            a.numeracion
        FROM 
            traslado AS a
        INNER JOIN
            comprobante AS c ON c.idComprobante = a.idComprobante
        INNER JOIN 
            motivoTraslado AS mt ON mt.idMotivoTraslado = a.idMotivoTraslado
        WHERE 
            a.idSucursalOrigen = ?
            AND
            mt.nombre LIKE CONCAT('%', ?, '%')`, [
            idSucursal,
            filter,
        ]);

        const data = result.map(item => ({
            idTraslado: item.idTraslado,

            comprobante: {
                idComprobante: item.idComprobante,
                nombre: item.nombreComprobante,
                serie: item.serie,
                numeracion: item.numeracion,
            },

            // persona: {
            //     idPersona: item.idPersona,
            //     idTipoDocumento: item.idTipoDocumento,
            //     documento: item.documento,
            //     informacion: item.informacion,
            //     direccion: item.direccion,

            //     ubigeo: {
            //         idUbigeo: item.idUbigeo,
            //         codigo: item.ubigeo,
            //         departamento: item.departamento,
            //         provincia: item.provincia,
            //         distrito: item.distrito,
            //     },
            // },
        }));

        return data;
    }

    async shippingGuide(req) {
        const { idTraslado } = req.params;

        const result = await conec.query(`
        SELECT
            tr.idTraslado,

            c.idComprobante,
            c.nombre AS nombreComprobante,
            tr.serie,
            tr.numeracion,

            suo.codigoAnexo AS codigoAnexoPartida,
            suo.direccion AS direccionPartida,
            ubpo.idUbigeo AS idUbigeoPartida,
            ubpo.departamento AS departamentoPartida,
            ubpo.provincia AS provinciaPartida,
            ubpo.distrito AS distritoPartida,
            ubpo.ubigeo AS ubigeoPartida,

            sud.codigoAnexo AS codigoAnexoLlegada,
            sud.direccion AS direccionLlegada,
            ubde.idUbigeo AS idUbigeoLlegada,
            ubde.departamento AS departamentoLlegada,
            ubde.provincia AS provinciaLlegada,
            ubde.distrito AS distritoLlegada,
            ubde.ubigeo AS ubigeoLlegada
        FROM 
            traslado tr
        INNER JOIN
            comprobante AS c ON c.idComprobante = tr.idComprobante
        LEFT JOIN 
            sucursal suo ON suo.idSucursal = tr.idSucursalOrigen
        LEFT JOIN 
            ubigeo ubpo ON ubpo.idUbigeo = suo.idUbigeo
        LEFT JOIN 
            sucursal sud ON sud.idSucursal = tr.idSucursalDestino
        LEFT JOIN 
            ubigeo ubde ON ubde.idUbigeo = sud.idUbigeo
        WHERE 
            tr.idTraslado = ?`, [
            idTraslado
        ]);

        if (result.length === 0) {
            throw new Error("No se encontro registros de la traslado.");
        }

        return result[0];
    }

    async shippingGuideDetails(req) {
        const { idTraslado } = req.params;

        const details = await conec.query(`
        SELECT 
            p.codigo,
            aj.idProducto,
            p.nombre as producto,
            m.nombre as medida,
            p.imagen,
            aj.cantidad            
        FROM 
            trasladoDetalle as aj
        INNER JOIN 
            producto as p on p.idProducto = aj.idProducto
        INNER JOIN 
            medida as m on m.idMedida = p.idMedida
        WHERE 
            aj.idTraslado = ?
        ORDER BY 
            aj.idTrasladoDetalle ASC`, [
            idTraslado
        ]);

        const newDetails = details.map(item => {
            return {
                imagen: firebaseService.getUrl(item.imagen),
                ...item,
            }
        });


        return newDetails;
    }

}

module.exports = new Traslado();