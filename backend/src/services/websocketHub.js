const { WebSocketServer } = require("ws");

class WebsocketHub {
  constructor(server) {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (socket) => {
      socket.send(
        JSON.stringify({
          type: "connected",
          message: "Realtime channel connected"
        })
      );
    });
  }

  broadcast(payload) {
    const data = JSON.stringify(payload);

    for (const client of this.wss.clients) {
      if (client.readyState === 1) {
        client.send(data);
      }
    }
  }
}

module.exports = WebsocketHub;
