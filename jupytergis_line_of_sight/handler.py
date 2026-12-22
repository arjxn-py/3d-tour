import asyncio
import json
from pathlib import Path
from weakref import WeakValueDictionary

from jupyter_core.paths import jupyter_data_dir
from jupyter_server.auth.decorator import ws_authenticated
from jupyter_server.base.handlers import JupyterHandler
from jupyter_server.base.websocket import WebSocketMixin
from jupyter_server.utils import url_path_join
from tornado import web
from tornado.websocket import WebSocketClosedError, WebSocketHandler

from .terrain import Terrain
from .world import Notes, World

MAX_MESSAGE_SIZE = 4096


class LineOfSightHandler(WebSocketMixin, WebSocketHandler, JupyterHandler):
    auth_resource = "contents"

    def initialize(self, worlds, terrain, notes):
        self._worlds = worlds
        self._terrain = terrain
        self._notes = notes
        self._world = None

    @property
    def max_message_size(self):
        return MAX_MESSAGE_SIZE

    @ws_authenticated
    async def get(self):
        user = self.current_user
        if not await self._can_read(user):
            raise web.HTTPError(403)
        self._document = self.get_query_argument("path")
        await super().get()

    async def _can_read(self, user):
        allowed = self.authorizer.is_authorized(self, user, "read", self.auth_resource)
        return await allowed if hasattr(allowed, "__await__") else allowed

    def open(self):
        super().open()
        self._world = self._worlds.setdefault(
            self._document,
            World(self._document, self._terrain, self._notes, self.log),
        )

    async def on_message(self, message):
        await self._world.receive(self, self.current_user.display_name, message)

    def on_close(self):
        super().on_close()
        if self._world:
            asyncio.ensure_future(self._world.leave(self))

    def send(self, message):
        try:
            self.write_message(json.dumps(message))
        except WebSocketClosedError:
            pass


def setup_handlers(web_app):
    notes = Path(jupyter_data_dir()) / "jupytergis_line_of_sight" / "notes.json"
    options = {"worlds": WeakValueDictionary(), "terrain": Terrain(), "notes": Notes(notes)}
    pattern = url_path_join(web_app.settings["base_url"], "jupytergis-line-of-sight")
    web_app.add_handlers(".*$", [(pattern, LineOfSightHandler, options)])
