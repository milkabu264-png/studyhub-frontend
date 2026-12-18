import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  mode: "browser", appType: "custom", server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = path => vite.ssrLoadModule("/src/" + path + ".ts");
const { calculateStatistics } = await load("features/statistics/statisticsUtils");
const { getVisibleTasks, DEFAULT_FILTERS } = await load("features/tasks/taskUtils");
const { communityRequest, removeProfile } = await load("services/local/community");
const { maintainRooms, lifetime } = await load("services/local/rooms");
const { focusRequest } = await load("services/local/focus");
const { taskRequest } = await load("services/local/tasks");

test("Неделя начинается в понедельник выбранной даты, включая воскресенье", () => {
  const tasks = ["06", "07", "13", "14"].map(day => ({ date: "2026-12-" + day, status: "active" }));
  for (const selected of ["2026-12-07", "2026-12-13"]) {
    const visible = getVisibleTasks(tasks, selected, { ...DEFAULT_FILTERS, range: "week" });
    assert.deepEqual(visible, tasks.slice(1, 3));
  }
});

test("Просроченную задачу можно изменить, но нельзя перенести в другое прошлое", () => {
  const task = { id: 1, status: "active", date: "2020-01-01", title: "Алгебра", difficulty: "easy" };
  const edit = date => taskRequest({}, { tasks: [task] }, new URL("http://localhost/tasks/1"), "PUT",
    () => ({ title: "Геометрия", difficulty: "hard", date }));
  edit(task.date);
  assert.equal(task.title, "Геометрия");
  assert.throws(() => edit("2020-01-02"), /Нельзя перенести/);
});

test("Московская полночь делит фокус без паузы, очки относятся к дате отметки", () => {
  const sessions = [{ status: "interrupted", spaceId: "room", segments: [
    { startedAt: "2026-12-01T20:59:00Z", endedAt: "2026-12-01T21:00:20Z" },
    { startedAt: "2026-12-01T21:00:50Z", endedAt: "2026-12-01T21:01:00Z" },
  ] }];
  const tasks = [{ date: "2026-11-29", completedAt: "2026-12-01T21:00:01Z", status: "completed", difficulty: "hard" }];
  const day = date => calculateStatistics(tasks, sessions, "range", { from: date, to: date });
  assert.equal(day("2026-12-01").focusSeconds, 60);
  assert.equal(day("2026-12-02").roomSeconds, 30);
  assert.equal(day("2026-12-01").points, 0);
  assert.equal(day("2026-12-02").points, 30);
});

function demo() {
  const accounts = Array.from({ length: 53 }, (_, i) => ({
    user: { id: i + 1, name: "Имя", username: "test_" + (i + 1) }, focusSessions: [],
  }));
  const db = { accounts, nextId: 54 };
  const request = (id, path, method = "POST", data) =>
    communityRequest(db, accounts[id - 1], new URL("/community" + path, "http://localhost"), method, () => data);
  const start = (id, spaceId, replaceSessionId) =>
    focusRequest(db, accounts[id - 1], "/focus/sessions", "POST", () =>
      ({ plannedSeconds: spaceId ? 43200 : 60, spaceId, replaceSessionId }));
  const create = (id, address = "", capacity = 2) => request(id, "/spaces", "POST",
    { name: "Учимся", category: "it", capacity, address, closed: !address, goal: "", previousId: null });
  const join = (id, room, previousId = null, access = "") =>
    request(id, "/spaces/" + room + "/join" + access, "POST", { previousId });
  return { db, request, create, start, join };
}

test("Запрос можно отменить или отклонить, дружбу можно прекратить с любой стороны", () => {
  const { request } = demo();
  const states = id => request(id, "", "GET").contacts.map(c => c.state);
  for (const actor of [1, 2]) {
    request(1, "/friends/2");
    assert.deepEqual(states(1), ["sent"]);
    assert.deepEqual(states(2), ["received"]);
    request(actor, "/friends/" + (3 - actor) + "?accepted=false", "DELETE");
    assert.deepEqual(states(1), []);
    assert.deepEqual(states(2), []);

    request(1, "/friends/2");
    request(2, "/friends/1/accept");
    assert.deepEqual(states(1), ["friend"]);
    assert.deepEqual(states(2), ["friend"]);
    request(actor, "/friends/" + (3 - actor) + "?accepted=true", "DELETE");
    assert.deepEqual(states(1), []);
    assert.deepEqual(states(2), []);
  }
});

test("Старый адрес личного чата не создаёт заявки и не даёт доступа к сообщениям", () => {
  const { request } = demo();
  const path = "/friends/2/messages";
  assert.throws(() => request(1, path, "POST"), /Раздел недоступен/);
  assert.deepEqual(request(2, "", "GET").contacts, []);
  request(1, "/friends/2");
  request(2, "/friends/1/accept");
  for (const method of ["GET", "POST"]) {
    assert.throws(() => request(1, path, method, { body: "Тест", nonce: "1" }), /Раздел недоступен/);
  }
});

test("При лимите у любой стороны запрос остаётся в ожидании, встречный запрос запрещён", () => {
  for (const full of [1, 2]) {
    const { request } = demo();
    for (let peer = 3; peer <= 52; peer++) {
      request(full, "/friends/" + peer);
      request(peer, "/friends/" + full + "/accept");
    }
    request(1, "/friends/2");
    assert.throws(() => request(2, "/friends/1"), /список друзей/);
    assert.throws(() => request(2, "/friends/1/accept"), /лимит в 50/);
    assert.equal(request(2, "", "GET").contacts.find(c => c.id === 1).state, "received");
    request(full, "/friends/3?accepted=true", "DELETE");
    request(2, "/friends/1/accept");
  }
});

test("Приватная ссылка, предпросмотр без вступления и приглашение с неизменным сроком", () => {
  const { db, request, create, join } = demo();
  const id = create(1);
  const room = db.community.rooms[0];
  const base = "/spaces/" + id;
  assert.throws(() => join(2, id), /ссылка/);
  assert.deepEqual(request(2, "/spaces", "GET"), []);
  request(1, base + "/messages", "POST", { nonce: "a", body: "Добро пожаловать" });
  assert.equal(request(2, base + "/messages?address=" + room.address, "GET").length, 1);
  assert.deepEqual(room.members, [1]);
  request(1, "/friends/2");
  request(2, "/friends/1/accept");
  request(1, base + "/invite/2");
  const original = { ...room.invites[0] };
  request(1, base + "/invite/2");
  request(2, "/friends/1?accepted=true", "DELETE");
  request(1, base + "/members/1", "DELETE");
  assert.deepEqual(room.invites, [original]);
  maintainRooms(db, original.expires);
  assert.throws(() => join(2, id, null, "?invitation=" + original.id), /истёк|завершила/);
});

test("Переход в заполненную комнату не сбрасывает участие и фокус", () => {
  const { db, create, join, start, request } = demo();
  const first = create(1, "Room-A");
  const second = create(2, "Room-B");
  join(3, second);
  const active = start(1, first);
  assert.throws(() => join(1, second, first), /нет свободных мест/);
  assert.equal(active.status, "active");
  assert.equal(db.community.rooms.find(r => r.id === first).owner, 1);
  request(3, "/spaces/" + second + "/members/3", "DELETE");
  join(1, second, first);
  assert.equal(active.status, "interrupted");
  assert.equal(db.community.rooms.filter(r => r.members.includes(1)).length, 1);
});

test("Переход между фокусами сверяет текущую сессию и сохраняет личный фокус при выходе", () => {
  const { create, start, request } = demo();
  const room = create(1);
  const personal = start(1);
  assert.throws(() => start(1, room, personal.id + 1), /Таймер уже изменился/);
  assert.equal(personal.status, "active");
  const shared = start(1, room, personal.id);
  assert.equal(personal.status, "interrupted");
  const next = start(1, undefined, shared.id);
  request(1, "/spaces/" + room + "/members/1", "DELETE");
  assert.equal(next.status, "active");
});

test("Чат ограничивает длину и частоту, пустая комната удаляет историю через 10 минут", () => {
  const { db, create, request, join } = demo();
  const room = create(1, "public");
  const send = body => request(1, "/spaces/" + room + "/messages", "POST", { nonce: body, body });
  assert.throws(() => send(" ".repeat(20)), /Введите/);
  assert.throws(() => send("а".repeat(1001)), /длинное/);
  send("Привет");
  assert.throws(() => send("Снова"), /5 секунд/);
  request(1, "/spaces/" + room + "/members/1", "DELETE");
  const state = db.community;
  maintainRooms(db, state.rooms[0].emptySince + lifetime - 1);
  assert.equal(state.messages.length, 1);
  join(2, room);
  assert.equal(state.rooms[0].owner, 2);
  request(2, "/spaces/" + room + "/members/2", "DELETE");
  maintainRooms(db, state.rooms[0].emptySince + lifetime);
  assert.deepEqual([state.rooms.length, state.messages.length], [0, 0]);
});

test("Передача владельца учитывает порядок вступления, исключение и бездействие", () => {
  const { db, create, request, join } = demo();
  const room = create(1, "test-room", 5);
  join(2, room);
  join(3, room);
  const base = "/spaces/" + room;
  request(1, base + "/owner/3", "PUT");
  request(3, base + "/members/2", "DELETE");
  assert.throws(() => join(2, room), /исключил/);
  removeProfile(db, 3);
  assert.equal(db.community.rooms[0].owner, 1);
  maintainRooms(db, Date.now() + 86400001);
  assert.deepEqual(db.community.rooms[0].members, []);
  assert.ok(db.accounts[0].inactiveSince);
});

test("Смена доступа отзывает старую ссылку, сохраняя приглашение и историю", () => {
  const { db, request, create, join } = demo();
  const id = create(1, "First-Room");
  const path = "/spaces/" + id;
  request(1, "/friends/2");
  request(2, "/friends/1/accept");
  request(1, path + "/invite/2");
  const invite = { ...db.community.rooms[0].invites[0] };
  request(1, path + "/messages", "POST", { nonce: "history", body: "История" });
  request(1, path, "PUT", { closed: true, capacity: 4 });
  const privateLink = db.community.rooms[0].address;
  assert.throws(() => join(2, id, null, "?address=first-room"), /недоступна/);
  assert.throws(() => request(3, path + "/messages", "GET"), /ссылка/);
  assert.equal(request(2, path + "/messages?invitation=" + invite.id, "GET")[0].body, "История");
  request(1, path, "PUT", { closed: false, capacity: 3, address: "new-room" });
  assert.throws(() => join(3, id, null, "?address=" + privateLink), /недоступна/);
  assert.equal(request(3, path + "/messages", "GET").length, 1);
  assert.deepEqual(db.community.rooms[0].invites, [invite]);
  join(2, id, null, "?invitation=" + invite.id);
  assert.deepEqual(db.community.rooms[0].invites, []);
});

test("Каталог показывает 20 открытых комнат за раз и скрывает заполненные по фильтру", () => {
  const { request, create, join } = demo();
  for (let i = 1; i <= 21; i++) create(i, "group-" + i);
  create(22);
  const search = params => request(23, "/spaces?" + params, "GET");
  assert.equal(search("").length, 20);
  assert.deepEqual(search("offset=20").map(room => room.address), ["group-1"]);
  const [first] = search("q=OUP-21");
  join(24, first.id);
  assert.equal(search("sort=full")[0].id, first.id);
  assert.equal(search("q=oup-21&free=1").length, 0);
});
