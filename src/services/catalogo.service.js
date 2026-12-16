const conec = require('../database/mysql-connection');
const {
    currentDate,
    currentTime,
    generateAlphanumericCode,
    renderTemplate,
    formatDecimal,
} = require('../tools/Tools');
const firebaseService = require('../common/fire-base');
const S3Singleton = require('../common/s3');
const { cssUrl, noImageUrl, catalogCssUrl, logoUrl } = require('../common/constants/paths.constants');
const { AxiosError, default: axios } = require('axios');

class Catalogo {

    async list(req) {
        const data = req.query;

        const list = await conec.procedure(`CALL Listar_Catalogos(?,?,?,?)`, [
            parseInt(data.opcion),
            data.buscar,
            parseInt(data.posicionPagina),
            parseInt(data.filasPorPagina)
        ]);

        const resultLista = list.map(function (item, index) {
            return {
                ...item,
                id: (index + 1) + parseInt(data.posicionPagina)
            }
        });

        const total = await conec.procedure(`CALL Listar_Catalogos_Count(?,?)`, [
            parseInt(data.opcion),
            data.buscar
        ]);

        return { "result": resultLista, "total": total[0].Total };
    }

    async create(req) {
        const data = req.body;

        let connection = null;
        try {
            connection = await conec.beginTransaction();

            const date = currentDate();
            const time = currentTime();

            // Genera un nuevo ID para el catálogo
            const listCatalogos = await conec.execute(connection, `SELECT idCatalogo FROM catalogo`);
            const idCatalogo = generateAlphanumericCode("CT0001", listCatalogos, 'idCatalogo');

            await conec.execute(connection, `
            INSERT INTO catalogo(
                idCatalogo,
                idSucursal,
                nombre,
                fecha,
                hora,
                idUsuario
            ) VALUES(?,?,?,?,?,?)`, [
                idCatalogo,
                data.idSucursal,
                data.nombre,
                date,
                time,
                data.idUsuario,
            ]);

            let count = 0;

            for (const item of data.productos) {
                count++;
                await conec.execute(connection, `
                INSERT INTO catalogoDetalle(
                    idCatalogoDetalle,
                    idCatalogo,
                    idProducto
                ) VALUES(?,?,?)`, [
                    count,
                    idCatalogo,
                    item.idProducto
                ]);
            }

            await conec.commit(connection);
            return {
                idCatalogo: idCatalogo,
                message: "Datos registrados correctamente.",
            };
        } catch (error) {
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }

    async id(req) {
        const data = req.params;

        const catalogo = await conec.query(`
        SELECT 
            p.idCatalogo,
            p.nombre,
            p.fecha,
            p.hora
        FROM 
            catalogo AS p
        WHERE 
            p.idCatalogo = ?`, [
            data.idCatalogo
        ]);

        const detalles = await conec.query(`
        SELECT
            idCatalogoDetalle AS id,
            p.idProducto,
            p.imagen,
            p.codigo,
            p.nombre,
            p.costo,
            pc.valor AS precio,
            c.nombre AS categoria,
            tp.nombre as tipoProducto,
            p.idTipoTratamientoProducto,
            p.idMedida,
            me.nombre AS unidad
        FROM 
            catalogoDetalle AS cd
        INNER JOIN 
            producto AS p ON p.idProducto = cd.idProducto
        INNER JOIN 
            medida AS me ON me.idMedida = p.idMedida
        INNER JOIN 
            categoria AS c ON c.idCategoria = p.idCategoria
        INNER JOIN 
            tipoProducto AS tp ON tp.idTipoProducto = p.idTipoProducto
        INNER JOIN 
            precio AS pc ON pc.idProducto = p.idProducto AND pc.preferido = 1
        WHERE 
            cd.idCatalogo = ?
        ORDER BY 
            cd.idCatalogoDetalle ASC`, [
            data.idCatalogo
        ]);

        const listaDetalles = detalles.map(item => {
            return {
                ...item,
                imagen: firebaseService.getUrl(item.imagen),
            }
        });

        return { "cabecera": catalogo[0], "detalles": listaDetalles };
    }

    async detail(req) {
        const data = req.params;

        const catalogo = await conec.query(`
        SELECT 
            p.idCatalogo,
            p.nombre,
            p.pdfEstado,
            DATE_FORMAT(p.fecha,'%d/%m/%Y') as fecha,
            p.hora,   
            CONCAT(u.nombres,' ',u.apellidos) AS usuario
        FROM 
            catalogo AS p
        INNER JOIN 
            usuario AS u ON u.idUsuario = p.idUsuario
        WHERE 
            p.idCatalogo = ?`, [
            data.idCatalogo
        ]);

        const detalles = await conec.query(`
        SELECT
            idCatalogoDetalle AS id,
            p.idProducto,
            p.nombre,
            p.codigo,
            p.imagen
        FROM 
            catalogoDetalle AS cd
        INNER JOIN 
            producto AS p ON p.idProducto = cd.idProducto
        WHERE 
            cd.idCatalogo = ?
        ORDER BY 
            cd.idCatalogoDetalle ASC`, [
            data.idCatalogo
        ]);

        const listaDetalles = detalles.map(item => {
            return {
                ...item,
                imagen: firebaseService.getUrl(item.imagen),
            }
        });

        return {
            "cabecera": catalogo[0],
            "detalles": listaDetalles
        };
    }

    async update(req) {
        const data = req.body;

        let connection = null;
        try {
            connection = await conec.beginTransaction();

            const date = currentDate();
            const time = currentTime();

            const catalogo = await conec.execute(connection, `
                SELECT 
                    pdfKey
                FROM 
                    catalogo 
                WHERE 
                    idCatalogo = ?`, [
                data.idCatalogo
            ]);

            if (catalogo.length === 0) {
                throw new Error("No se encontro registros del catálogo.");
            }

            await S3Singleton.deleteObject(catalogo[0].pdfKey);

            await conec.execute(connection, `
            UPDATE 
                catalogo 
            SET
                nombre = ?,
                fecha = ?,
                hora = ?,
                pdfEstado = ?
            WHERE 
                idCatalogo = ?`, [
                data.nombre,
                date,
                time,
                "LIBRE",
                data.idCatalogo,
            ]);

            await conec.execute(connection, `DELETE FROM catalogoDetalle WHERE idCatalogo = ?`, [
                data.idCatalogo
            ]);

            let count = 0;
            for (const item of data.productos) {
                count++;
                await conec.execute(connection, `
                INSERT INTO catalogoDetalle(
                    idCatalogoDetalle,
                    idCatalogo,
                    idProducto
                ) VALUES(?,?,?)`, [
                    count,
                    data.idCatalogo,
                    item.idProducto
                ]);
            }

            await conec.commit(connection);
            return {
                idCatalogo: data.idCatalogo,
                message: "Datos actualizdos correctamente.",
            };
        } catch (error) {
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }

    async pdf(req) {
        const data = req.params;

        const catalogo = await conec.query(`
            SELECT 
                c.nombre,
                c.pdfKey,
                c.pdfEstado
            FROM 
                catalogo c
            WHERE 
                c.idCatalogo = ?`, [
            data.idCatalogo
        ]);

        if (catalogo.length === 0) {
            throw new Error("No se encontro registros de la catalogo.");
        }

        if (catalogo[0].pdfEstado === "PENDIENTE") {
            return {
                status: "procesando",
                message: "Aun no se ha completado la generación del catálogo. Intente nuevamente en un par de minutos.",
            }
        }

        if (catalogo[0].pdfEstado === "ERROR") {
            throw new Error("Se produjo un error al generar el catálogo.");
        }

        if (catalogo[0].pdfEstado === "LISTO") {
            if (catalogo[0].pdfKey) {
                const url = await S3Singleton.getSignedUrlFromS3(catalogo[0].pdfKey);
                return { url };
            }
        }

        const empresa = await conec.query(`
        SELECT
            documento,
            razonSocial,
            nombreEmpresa,
            paginaWeb,
            rutaLogo
        FROM 
            empresa`);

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

        const moneda = await conec.query(`
        SELECT 
            codiso,
            simbolo
        FROM 
            moneda 
        WHERE 
            nacional = 1;`);

        const productos = await conec.query(`
        SELECT 
            p.idProducto,
            p.nombre,
            p.codigo,
            p.imagen,
            p.descripcionCorta,
            md.nombre AS nombreMedido
        FROM 
            catalogo AS c
        INNER JOIN 
            catalogoDetalle AS cd ON c.idCatalogo = cd.idCatalogo
        INNER JOIN
            producto AS p ON cd.idProducto = p.idProducto
        INNER JOIN 
            medida AS md ON md.idMedida = p.idMedida 
        WHERE 
            c.idCatalogo = ?
        ORDER BY 
            p.nombre ASC`, [
            data.idCatalogo
        ]);

        const listaProductos = await Promise.all(productos.map(async (item) => {
            // Clonar el objeto eliminando 'nombreMedido'
            const { nombreMedido, ...copy } = item;

            const precios = await conec.query(`
                SELECT
                    ROW_NUMBER() OVER () AS id,
                    nombre,
                    valor AS precio
                FROM 
                    precio 
                WHERE 
                    idProducto = ? AND preferido = 1`, [
                item.idProducto
            ]);

            return {
                ...copy,
                imagen: firebaseService.getUrl(item.imagen) ?? noImageUrl,
                medida: { nombre: nombreMedido },
                precios,
            };
        }));

        const title = `CATALOGO PRODUCTOS - ${catalogo[0].nombre.toUpperCase()}`;

        const html = await renderTemplate('catalogo/a4', {
            style: cssUrl,
            icon: logoUrl,
            catalogStyle: catalogCssUrl,
            title: title,
            year: currentDate().split('-')[0],
            formatDecimal,
            empresa: {
                ...empresa[0],
                rutaLogo: firebaseService.getUrl(empresa[0].rutaLogo),
            },

            sucursal: {
                nombre: sucursal[0].nombre,
                telefono: sucursal[0].telefono,
                celular: sucursal[0].celular,
                email: sucursal[0].email,
                paginaWeb: empresa[0].paginaWeb,
                direccion: sucursal[0].direccion,
                ubigeo: {
                    departamento: sucursal[0].departamento,
                    provincia: sucursal[0].provincia,
                    distrito: sucursal[0].distrito
                }
            },

            moneda: moneda[0],
            productos: listaProductos,
        });

        // Enviar el mensaje a la cola
        // RabbitMQ.publish(CATALOG_PDF_GENERATED_QUEUE, CATALOG_PDF_GENERATED_PATTERN, payload);

        const payload = {
            title: title,
            htmlContent: html,
            paper: {
                paperType: 'A4',
                width: 0,
                height: 0,
            },
            outputType: 'pdf',
            executionMode: "background",
            data: {
                idCatalogo: data.idCatalogo,
                tenant: process.env.DB_NAME,
                documento: empresa[0].documento,                
                webhook: `${process.env.APP_URL}/api/catalogo/pdf/webhook`
            }
        };

        const options = {
            method: 'POST',
            url: `${process.env.APP_PDF}/html-to-pdf`,
            headers: {
                'Content-Type': 'application/json',
            },
            data: payload
        };

        const response = await axios.request(options);


        if (response.status < 200 || response.status >= 300) {
            const error = new AxiosError(
                'No se pudo enviar el catálogo a procesar.',
                'ERR_BAD_RESPONSE'
            );

            throw error;
        }

        console.log(response.data)

        await conec.query(`
            UPDATE 
                catalogo 
            SET 
                pdfEstado = 'PENDIENTE' 
            WHERE 
                idCatalogo = ?`, [
            data.idCatalogo
        ]);

        return {
            status: "procesando",
            message: "Se ha enviado el mensaje a la cola. Intente nuevamente en un par de minutos."
        };
    }

    async pdfWebhook(req) {
        let connection = null;

        try {
            const { key, status, idCatalogo } = req.body;

            connection = await conec.beginTransaction();

            await conec.execute(connection, `
            UPDATE
                catalogo 
            SET
                pdfKey = ?,
                pdfEstado = ?
            WHERE
                idCatalogo = ?`, [
                key,
                status,
                idCatalogo
            ]);

            await conec.commit(connection);

            return "Ok";
        } catch (error) {
            if (connection != null) {
                await conec.rollback(connection);
            }

            throw error;
        }
    }
}

module.exports = new Catalogo();