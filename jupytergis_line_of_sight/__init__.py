def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupytergis-line-of-sight"}]


def _jupyter_server_extension_points():
    return [{"module": "jupytergis_line_of_sight"}]


def _load_jupyter_server_extension(server_app):
    from .handler import setup_handlers

    setup_handlers(server_app.web_app)
