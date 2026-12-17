import os
from flask import Flask, jsonify, request, make_response, send_from_directory
from flask_cors import CORS
from config import Config
from controllers.catalog_controller import catalog_bp
from controllers.auth_controller import auth_bp
from controllers.cart_controller import cart_bp
from controllers.order_controller import order_bp
from controllers.admin_controller import admin_bp




def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    app.register_blueprint(cart_bp)
    app.register_blueprint(order_bp)
    app.register_blueprint(admin_bp)

    CORS(
    app,
    origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://eecs4413-project.netlify.app",
    ],
    allow_headers=["Content-Type", "Authorization", "X-Guest-Session-Id"],
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    uploads_root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")

    def _apply_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = (
            "Content-Type, Authorization, X-Guest-Session-Id"
        )
        return response

    @app.before_request
    def handle_preflight():
        if request.method == "OPTIONS":
            return _apply_cors_headers(make_response("", 200))

    @app.after_request
    def add_cors_headers(response):
        return _apply_cors_headers(response)

    app.register_blueprint(catalog_bp)
    app.register_blueprint(auth_bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"status": "ok"}), 200

    @app.route("/uploads/<path:filename>", methods=["GET"])
    def serve_uploaded_file(filename):
        return send_from_directory(uploads_root, filename)

    @app.errorhandler(Exception)
    def handle_unexpected_error(err):
        import traceback
        traceback.print_exc()
        resp = jsonify({"error": str(err)})
        resp.status_code = 500
        return _apply_cors_headers(resp)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)