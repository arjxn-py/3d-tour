def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupytour"}]


def _jupyter_server_extension_points():
    return [{"module": "jupytour"}]


def _load_jupyter_server_extension(server_app):
    from .handler import setup_handlers

    setup_handlers(server_app.web_app)
