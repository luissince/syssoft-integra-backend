const axios = require("axios");
const conec = require("../database/mysql-connection");
const { ClientError } = require("../tools/Error");

const WINDOW_MS = 24 * 60 * 60 * 1000;

class YCloudService {
    constructor() {
        this.sessions = this.sessions.bind(this);
        this.sessionsDelete = this.sessionsDelete.bind(this);
        this.qr = this.qr.bind(this);
        this.status = this.status.bind(this);
        this.restart = this.restart.bind(this);
        this.logout = this.logout.bind(this);

        this.sendText = this.sendText.bind(this);
        this.sendDocument = this.sendDocument.bind(this);

        this.api = axios.create({
            baseURL: process.env.YCLOUD_URL,
            timeout: 30000,
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        });
    }

    async validatePdfUrl(url) {
        try {
            const response = await axios.head(url, {
                timeout: 5000,
                maxRedirects: 5,
            });

            return (
                response.status === 200 &&
                response.headers["content-type"]?.includes("application/pdf")
            );
        } catch (error) {
            return false;
        }
    }

    async getConfig() {
        const rows = await conec.query(`
        SELECT
            razonSocial,
            nombreEmpresa,
            ycloudApiKey,
            numeroWhatsapp
        FROM 
            empresa
        LIMIT 
            1`);

        if (!rows.length) {
            throw new ClientError(
                "No se pudo obtener la configuración de la empresa."
            );
        }

        const { numeroWhatsapp, ycloudApiKey, razonSocial, nombreEmpresa } = rows[0];

        if (!numeroWhatsapp || !ycloudApiKey) {
            throw new ClientError(
                "Configura el número de WhatsApp y la API key de YCloud."
            );
        }

        return {
            legalName: nombreEmpresa || razonSocial,
            apiKey: ycloudApiKey,
            from: numeroWhatsapp
        };
    }

    async sessions() {
        const config = await this.getConfig();

        const response = await this.api.post("/api/sessions", {
            "name": config.legalName,
            "phone": config.from
        });

        const empresa = await conec.query(`
        SELECT
            idEmpresa
        FROM
            empresa
        LIMIT 
            1`);

        console.log(response.data)

        await conec.query(`
        UPDATE 
            empresa
        SET
            ycloudApiKey = ?
        WHERE
            idEmpresa = ?`, [
            response.data.token,
            empresa[0].idEmpresa,
        ]);

        return "Se ha creado su token de sessión correctamente.";
    }

    async sessionsDelete() {
        const config = await this.getConfig();

        const response = await this.api.delete("/api/sessions", {
            headers: {
                "Authorization": `Bearer ${config.apiKey}`
            }
        });

        return response.data;
    }

    async qr() {
        const config = await this.getConfig();

        const response = await this.api.get("/api/qr", {
            headers: {
                "Authorization": `Bearer ${config.apiKey}`
            }
        });

        return response.data;
    }

    async status() {
        const config = await this.getConfig();

        const response = await this.api.get("/api/status", {
            headers: {
                "Authorization": `Bearer ${config.apiKey}`
            }
        });

        return response.data;
    }

    async restart() {
        const config = await this.getConfig();

        const response = await this.api.post("/api/session/restart", {}, {
            headers: {
                "Authorization": `Bearer ${config.apiKey}`
            }
        });

        return response.data;
    }

    async logout() {
        const config = await this.getConfig();

        const response = await this.api.post("/api/session/logout", {}, {
            headers: {
                "Authorization": `Bearer ${config.apiKey}`
            }
        });

        return response.data;
    }

    async sendText(req) {
        const { to, message } = req.body;

        if (!to || !message) {
            throw new ClientError(
                "El destinatario y el mensaje son obligatorios."
            );
        }

        const config = await this.getConfig();

        const response = await this.api.post(
            "/api/send/text",
            {
                "to": to,
                "text": message
            },
            {
                headers: {
                    Authorization: `Bearer ${config.apiKey}`
                }
            }
        );

        return response.data;

        //     const isOpen = await this.isWindowOpen(to);

        //     if (!isOpen) {
        //         return this.textTemplate(to, name);
        //     }

        //     return this.postMessage({
        //         to,
        //         type: "text",
        //         text: { body: message },
        //     });
    }

    async sendDocument(req) {
        const { to, url, filename, caption } = req.body;

        if (!to || !url || !filename) {
            throw new ClientError(
                "El destinatario, URL y nombre del archivo son obligatorios."
            );
        }

        const isValidPdf = await this.validatePdfUrl(url);

        if (!isValidPdf) {
            throw new ClientError(
                "El documento no está disponible o no es un PDF válido."
            );
        }

        const config = await this.getConfig();

        const response = await this.api.post(
            "/api/send/document",
            {
                "to": to,
                "url": url,
                "filename": filename,
                "mimetype": "application/pdf",
                "caption": caption
            },
            {
                headers: {
                    Authorization: `Bearer ${config.apiKey}`
                }
            }
        );

        return response.data;

        // const isOpen = await this.isWindowOpen(to);

        // if (!isOpen) {
        //     return this.documentTemplate({
        //         to,
        //         url,
        //         filename,
        //         name,
        //         caption,
        //     });
        // }

        // return this.postMessage({
        //     to,
        //     type: "document",
        //     document: {
        //         link: url,
        //         filename,
        //         ...(caption ? { caption } : {}),
        //     },
        // });
    }

    async postMessage(payload) {
        const config = await this.getConfig();

        const response = await this.api.post(
            "/whatsapp/messages",
            {
                from: config.from,
                ...payload,
            },
            {
                headers: {
                    "X-API-Key": config.apiKey,
                },
            }
        );

        return response.data;
    }

    async isWindowOpen(phone) {
        const rows = await conec.query(`
        SELECT 
            ultimoMensaje
        FROM 
            whatsappClienteSesion
        WHERE 
            telefono = ?
        LIMIT 1`, [
            phone
        ]);

        if (!rows.length || !rows[0].ultimoMensaje) {
            return false;
        }

        const lastMessage = new Date(rows[0].ultimoMensaje).getTime();

        const elapsed = Date.now() - lastMessage;

        return elapsed >= 0 && elapsed < WINDOW_MS;
    }

    async textTemplate(to, customerName) {
        const config = await this.getConfig();

        const response = await this.api.post(
            "/whatsapp/messages",
            {
                from: config.from,
                to,
                type: "template",
                template: {
                    name: "texto_comercial",
                    language: { code: "es" },
                    components: [
                        {
                            type: "header",
                            parameters: [
                                {
                                    type: "text",
                                    text: config.legalName,
                                },
                            ],
                        },
                        {
                            type: "body",
                            parameters: [
                                {
                                    type: "text",
                                    text: customerName || "cliente",
                                },
                            ],
                        },
                    ],
                },
            },
            {
                headers: {
                    "X-API-Key": config.apiKey,
                },
            }
        );

        return response.data;
    }

    async documentTemplate({
        to,
        url,
        filename,
        customerName,
        caption,
    }) {
        const config = await this.getConfig();

        const response = await this.api.post(
            "/whatsapp/messages",
            {
                from: config.from,
                to,
                type: "template",
                template: {
                    name: "documento_comercial",
                    language: { code: "es" },
                    components: [
                        {
                            type: "header",
                            parameters: [
                                {
                                    type: "document",
                                    document: {
                                        link: url,
                                        filename,
                                    },
                                },
                            ],
                        },
                        {
                            type: "body",
                            parameters: [
                                {
                                    type: "text",
                                    text: customerName || 'cliente',
                                },
                                {
                                    type: "text",
                                    text: caption || 'comprobante',
                                },
                            ],
                        },
                    ],
                },
            },
            {
                headers: {
                    "X-API-Key": config.apiKey,
                },
            }
        );

        return response.data;
    }

    async webhook(req) {
        const event = req.body;

        // Procesar únicamente mensajes entrantes
        if (event.type !== "whatsapp.inbound_message.received") {
            return "ok";
        }

        const message = event.whatsappInboundMessage;

        const phone = message?.from;
        const messageDate = message?.sendTime || event.createTime;

        if (!phone || !messageDate) {
            return "ok";
        }

        await conec.query(`
            INSERT INTO whatsappClienteSesion(
                telefono, 
                ultimoMensaje
            ) VALUES (?, ?)
            ON DUPLICATE KEY UPDATE
                ultimoMensaje = GREATEST(
                    ultimoMensaje,
                    VALUES(ultimoMensaje)
                )
            `,
            [phone, new Date(messageDate)]
        );

        return "ok";
    }
}

module.exports = new YCloudService();