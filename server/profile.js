const fail = (status, message, code) => {
  throw Object.assign(new Error(message), { status, code });
};

export const AVATARS = [
  "luma-turtle",
  "owl-scholar",
  "fox-explorer",
  "cat-reader",
  "bear-mentor",
  "panda-coder",
  "rabbit-runner",
  "shiba-buddy",
  "koala-calm",
  "penguin-pro",
];

export function installProfile({ app, db, now, requireUser }) {
  const getUser = (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id);

  app.get("/api/profile/identity", requireUser, (req, res) => {
    const user = getUser(req.user.id);
    res.json({
      name: user.name,
      avatarId: user.avatar_id ?? null,
      avatars: [...AVATARS],
    });
  });

  app.patch("/api/profile/identity", requireUser, (req, res) => {
    const body = req.body ?? {};
    if (Object.keys(body).some((key) => key !== "name" && key !== "avatarId"))
      fail(400, "Hanya nama dan avatar yang dapat diubah.");
    const hasName = Object.prototype.hasOwnProperty.call(body, "name");
    const hasAvatar = Object.prototype.hasOwnProperty.call(body, "avatarId");
    if (!hasName && !hasAvatar)
      fail(400, "Tidak ada perubahan untuk disimpan.");

    const fields = [];
    const values = [];
    if (hasName) {
      if (
        typeof body.name !== "string" ||
        body.name.trim().length < 2 ||
        body.name.trim().length > 40
      )
        fail(400, "Nama harus 2–40 karakter.");
      fields.push("name=?");
      values.push(body.name.trim());
    }
    if (hasAvatar) {
      if (body.avatarId !== null && !AVATARS.includes(body.avatarId))
        fail(400, "Avatar tidak valid.");
      fields.push("avatar_id=?");
      values.push(body.avatarId);
    }

    db.prepare(`UPDATE users SET ${fields.join(",")} WHERE id=?`).run(
      ...values,
      req.user.id,
    );
    const user = getUser(req.user.id);
    res.json({ name: user.name, avatarId: user.avatar_id ?? null });
  });
}
