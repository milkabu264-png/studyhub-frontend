import type { UserId } from "../../types/auth";
import { USE_LOCAL_DATA } from "../../services/apiMode";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { change, get, useAction, useResource, type Message } from "./community";
import { Username } from "./Profile";
import { Avatar, Retry } from "./Shared";
import { ROOM_MESSAGE_LIMIT } from "./chatLimits";

interface ChatProps {
  userId: UserId;
  space?: string;
  peer?: UserId;
  title: string;
  readOnly?: boolean;
  member?: boolean;
  access?: string;
}

function nonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + byte.toString(16).padStart(2, "0")).join("");
}

function mergeMessages(previous: Message[] = [], latest: Message[]) {
  if (latest.length < 50 || !previous.length || previous.at(-1)!.id < latest[0].id) return latest;
  return [...previous.filter(message => message.id < latest[0].id), ...latest];
}

export default function Chat({ userId, space, peer, title, readOnly = false, member, access = "" }: ChatProps) {
  const path = (space ? "/spaces/" + space : "/friends/" + peer) + "/messages";
  const topic = space ? "chat/" + space : "direct/" + peer;
  const { data, error, reload, received } = useResource<Message[]>(path + access, topic, USE_LOCAL_DATA ? mergeMessages : undefined);
  const [past, setPast] = useState<Message[]>([]);
  const [reachedStart, setReachedStart] = useState(false);
  const history = data ? [...past, ...data] : [];
  const hasOlder = USE_LOCAL_DATA && !reachedStart && history.length >= 50;
  const [draft, setDraft] = useState("");
  const tooLong = !!space && draft.length > ROOM_MESSAGE_LIMIT;
  const messageId = useRef("");
  const feed = useRef<HTMLDivElement>(null);
  const stickToEnd = useRef(true);
  const previousHeight = useRef(0);
  const { run, busy } = useAction(false, "Не удалось отправить сообщение. Попробуйте позже");
  const older = useAction();

  useLayoutEffect(() => {
    const list = feed.current;
    if (!list) return;
    if (previousHeight.current) {
      list.scrollTop += list.scrollHeight - previousHeight.current;
      previousHeight.current = 0;
    } else if (stickToEnd.current) list.scrollTop = list.scrollHeight;
  }, [data, past]);

  function loadOlder() {
    void older.run(async () => {
      const earlier = await get<Message[]>(path + access + (access ? "&before=" : "?before=") + history[0].id);
      setReachedStart(earlier.length < 50);
      if (earlier.length) {
        previousHeight.current = feed.current?.scrollHeight ?? 0;
        setPast(current => [...earlier, ...current]);
      }
    });
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (readOnly || !data || !draft.trim() || busy || tooLong) return;
    messageId.current ||= nonce();
    void run(async () => {
      await change(path, "POST", { body: draft.trim(), nonce: messageId.current });
      stickToEnd.current = true;
      setDraft("");
      messageId.current = "";
      await reload();
    });
  }

  return <section className="co-chat" aria-label={title}>
    <h2>{title}</h2>
    {error && <Retry error={error} reload={reload} />}
    <div ref={feed} className="co-feed" role="log" aria-label="История сообщений" onScroll={event => {
      const element = event.currentTarget;
      stickToEnd.current = element.scrollHeight - element.scrollTop - element.clientHeight < 70;
    }}>
      {!data && !error && <p className="co-muted" role="status">Загружаем сообщения…</p>}
      {data && hasOlder && <button className="co-text" disabled={older.busy} onClick={loadOlder}>Ранние сообщения</button>}
      {data && !history.length && <p className="co-muted">Здесь пока нет сообщений</p>}
      {data && history.map(message => {
        const date = new Date(message.sentAt);
        const own = message.sender === userId;
        return <article className={own ? "co-message own" : "co-message"} key={message.id}>
          {!own && <Avatar person={{ id: message.sender, nickname: message.nickname }} />}
          <div>
            <div className="co-between">
              <Username person={{ id: message.sender, nickname: message.nickname }} />
              <time title={date.toLocaleString("ru-RU")}>
                {date.toDateString() !== new Date(received).toDateString() && date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) + " "}
                {date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
              </time>
            </div>
            <p>{message.body}</p>
          </div>
        </article>;
      })}
    </div>
    {tooLong && <div className="co-notice" role="alert">Сократите сообщение до {ROOM_MESSAGE_LIMIT} символов.</div>}
    {readOnly ? <p className="co-read-only">{member ? "Отправляйте сообщения во вкладке «Текущая комната»." : "Чтобы писать в чат, вступите в комнату."}</p> :
    <form className="co-compose" onSubmit={send}>
      <textarea className="co-field" aria-label="Сообщение" maxLength={space ? undefined : 2000} rows={1}
        placeholder="Сообщение…" value={draft} readOnly={busy}
        onChange={event => { setDraft(event.target.value); messageId.current = ""; }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }} />
      <button className="button button-primary" aria-label="Отправить" disabled={!data || !draft.trim() || busy || tooLong}><Send size={17} /></button>
    </form>}
  </section>;
}
