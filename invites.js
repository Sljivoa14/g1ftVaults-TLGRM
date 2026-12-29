// ---------- INVITES AND SHARING ----------
// Loaded before script.js, like collectibles.js; uses their helpers when called.
//
// Invites: every player has their own link. When a new player who used it claims their first item,
//   both get a streak freeze. The server counts it, this file only shows it.
// Sharing: the server writes the message (only about things you really have) and stores it at Telegram,
//   then Telegram's own chat picker opens. Nothing is sent until you pick a chat.

const myInvite = () => (state.col && state.col.invite) || {};

// kind: "item" (id = your copy), "set" (id = set), "rank" (id = "week" or "all"), "invite"
function share(kind, id = "") {
  run("share", null, { kind, shareId: String(id) })
    .then(d => {
      const s = d.share;
      haptic("light");
      if (s.id && tg.shareMessage && tg.isVersionAtLeast("8.0")) {
        tg.shareMessage(s.id);
      }
      // older Telegram apps: the plain share page, with the same text and link
      else {
        tg.openTelegramLink(
          "https://t.me/share/url?url=" +
            encodeURIComponent(s.link) +
            "&text=" +
            encodeURIComponent(s.text)
        );
      }
    })
    .catch(fail);
}

function copyInvite() {
  const link = myInvite().link;
  if (!link) {
    return;
  }
  const done = () => {
    haptic("success");
    ask("Link copied", "Send it to a friend who doesn't play FV Gifts yet.", [{ type: "close" }]);
  };
  // some phones block the clipboard inside an app: show the link instead
  const manual = () => ask("Your invite link", link, [{ type: "close" }]);
  if (navigator.clipboard) {
    navigator.clipboard.writeText(link).then(done, manual);
  } else {
    manual();
  }
}

// Profile
function invitePanelHTML() {
  const v = myInvite();
  if (!v.link) {
    return "";
  }
  const got = Number(v.rewarded) || 0;
  const waiting = Math.max(0, (Number(v.joined) || 0) - got);
  const count = [
    got ? `${got} friend${got === 1 ? "" : "s"} joined` : "",
    waiting ? `${waiting} still ${waiting === 1 ? "has" : "have"} to claim a first item` : ""
  ]
    .filter(Boolean)
    .join(" · ");
  return `
    <div class="panel">
      <h4>Invite a friend</h4>
      <p class="muted">You both get a streak freeze when your friend claims their first item. It only works for people who are new to FV Gifts.</p>
      ${count ? `<p class="inv-count">${ico("users")}${count}</p>` : ""}
      <div class="inv-actions">
        <button class="big-btn" onclick="share('invite')">${ico("share")}Share my link</button>
        <button class="ghost-btn" onclick="copyInvite()">Copy link</button>
      </div>
    </div>`;
}

// Market: a new player who came through a friend's link sees what the first claim brings
function renderInviteNote() {
  document.getElementById("inviteNote").innerHTML =
    !loading && !loadError && myInvite().pending
      ? `<div class="panel inv-note">${ico("snow")}<p><b>A friend invited you.</b> Claim your first item and you both get a streak freeze.</p></div>`
      : "";
}
