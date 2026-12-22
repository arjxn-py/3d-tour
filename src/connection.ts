import { URLExt } from '@jupyterlab/coreutils';
import type { ServerConnection } from '@jupyterlab/services';

import type { FromClient, FromServer } from './protocol';

const RETRY = 1500;
const SLOWEST_RETRY = 60_000;

export class Connection {
  private readonly url: string;
  private readonly settings: ServerConnection.ISettings;
  private readonly receive: (message: FromServer) => void;
  private readonly status: (online: boolean) => void;
  private socket: WebSocket;
  private standing: FromClient | null = null;
  private closed = false;
  private retry = RETRY;
  private wasOnline = false;

  constructor(
    settings: ServerConnection.ISettings,
    path: string,
    receive: (message: FromServer) => void,
    status: (online: boolean) => void
  ) {
    const query = settings.appendToken && settings.token ? { path, token: settings.token } : { path };
    this.url =
      URLExt.join(settings.wsUrl, 'jupytergis-line-of-sight') + URLExt.objectToQueryString(query);
    this.settings = settings;
    this.receive = receive;
    this.status = status;
    this.open();
  }

  send(message: FromClient): boolean {
    if (message.type === 'stand') {
      this.standing = message;
    }
    if (this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify(message));
    return true;
  }

  close(): void {
    this.closed = true;
    this.socket.close();
  }

  private open(): void {
    this.socket = new this.settings.WebSocket(this.url);
    this.socket.onmessage = ({ data }) => this.receive(JSON.parse(data));
    this.socket.onopen = () => {
      this.wasOnline = true;
      this.retry = RETRY;
      this.status(true);
      if (this.standing) {
        this.send(this.standing);
      }
    };
    this.socket.onclose = () => {
      if (!this.closed) {
        if (this.wasOnline) {
          this.status(false);
        }
        setTimeout(() => this.closed || this.open(), this.retry);
        this.retry = Math.min(SLOWEST_RETRY, this.retry * 2);
      }
    };
  }
}
