"""Settings for the UI tests only: this server has no password."""

from jupyterlab.galata import configure_jupyter_server

configure_jupyter_server(c)  # noqa: F821
c.ServerApp.port = 8999  # noqa: F821
c.LabApp.collaborative = True  # noqa: F821
