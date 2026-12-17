import http from "http";
import admin from "firebase-admin";

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS, GET");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const send = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (req.method === "GET" && req.url === "/") {
    return send(200, { message: "ADIL ESPORTS backend is running" });
  }

  if (req.method !== "POST" || req.url !== "/join") {
    return send(404, { error: "Route not found" });
  }

  try {
    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return send(401, { error: "Please login first" });
    }

    const token = authHeader.substring(7);
    const decoded = await admin.auth().verifyIdToken(token);
    const uid = decoded.uid;

    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 10000) {
        return send(413, { error: "Request too large" });
      }
    }

    const data = JSON.parse(body || "{}");
    const tournamentId = String(data.tournamentId || "").trim();

    if (!tournamentId || tournamentId.includes("/")) {
      return send(400, { error: "Invalid tournament ID" });
    }

    const userRef = db.collection("users").doc(uid);
    const tournamentRef = db.collection("tournaments").doc(tournamentId);

    const safeTournamentId = Buffer
      .from(tournamentId)
      .toString("base64url");

    const joinRef = db.collection("joinRequests")
      .doc(uid + "_" + safeTournamentId);

    const result = await db.runTransaction(async (tx) => {
      const joinDoc = await tx.get(joinRef);

      if (joinDoc.exists) {
        throw new Error("ALREADY_JOINED");
      }

      const userDoc = await tx.get(userRef);
      const tournamentDoc = await tx.get(tournamentRef);

      if (!userDoc.exists) {
        throw new Error("USER_NOT_FOUND");
      }

      if (!tournamentDoc.exists) {
        throw new Error("TOURNAMENT_NOT_FOUND");
      }

      const user = userDoc.data();
      const tournament = tournamentDoc.data();

      const fee = Number(tournament.fee || 0);
      const balanceField =
        user.balance !== undefined ? "balance" : "coins";
      const balance = Number(user[balanceField] || 0);

      if (!Number.isFinite(fee) || fee < 0) {
        throw new Error("INVALID_ENTRY_FEE");
      }

      if (balance < fee) {
        throw new Error("INSUFFICIENT_COINS");
      }

      const newBalance = balance - fee;

      tx.update(userRef, {
        [balanceField]: newBalance
      });

      tx.set(joinRef, {
        playerUid: uid,
        playerName: user.displayName || decoded.name || "Player",
        playerEmail: user.email || decoded.email || "",
        tournamentId: tournamentId,
        tournamentTitle: tournament.title || "Free Fire Tournament",
        entryFee: fee,
        status: "Joined",
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { newBalance, fee };
    });

    return send(200, {
      success: true,
      message: "Tournament joined successfully",
      deductedCoins: result.fee,
      balance: result.newBalance
    });

  } catch (error) {
    const messages = {
      ALREADY_JOINED: "You have already joined this tournament",
      USER_NOT_FOUND: "Player account not found",
      TOURNAMENT_NOT_FOUND: "Tournament not found",
      INVALID_ENTRY_FEE: "Tournament entry fee is invalid",
      INSUFFICIENT_COINS: "You do not have enough coins"
    };

    const message = messages[error.message];

    if (message) {
      return send(400, { error: message });
    }

    console.error(error);
    return send(500, { error: "Server error. Please try again." });
  }
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log("ADIL ESPORTS backend running on port " + PORT);
});
