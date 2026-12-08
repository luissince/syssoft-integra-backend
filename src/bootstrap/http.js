const { ClientError } = require("../tools/Error");
const ErrorAxios = require("../tools/ErrorAxios");
const logger = require("../tools/Logger");
const { sendClient, sendError } = require("../tools/Message");
const axios = require("axios");

module.exports = function startHttpServer(app) {
    // middleware 404
    app.use((req, res) => {
        res.status(404).json({ message: "Route not found" });
    });

    // middleware global de errores (SIEMPRE al final)
    app.use((err, req, res, next) => {
        if (err instanceof ClientError) {
            return sendClient(res, {
                message: err.message || "Error de cliente",
                body: err.body ?? null
            }, "Client Error", err);
        }

        if (axios.isAxiosError(err)) {
            console.log(err.response)
            const errorAxios = new ErrorAxios(err);
            return sendError(res, errorAxios.getMessage(), " Axios", err);
        }

        return sendError(res, "Se produjo un error de servidor, intente nuevamente.", "Server", err);
    });

    app.listen(
        app.get("port"),
        '::',
        () => {
            logger.info(
                `🚀 HTTP iniciado en puerto ${app.get("port")}`
            );
        }
    );
};