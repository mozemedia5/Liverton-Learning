import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useChatScrollAndComposer } from '../src/hooks/useChatScrollAndComposer';
import '../src/index.css';

/**
 * E2E fixture for the chat scroll + composer behaviour.
 *
 * This mounts the *production* hook (`useChatScrollAndComposer`) inside a
 * minimal shell that mirrors the real chat page structure (100dvh flex
 * column, fixed header, only the message list scrolls, pinned composer).
 * Messages are local fixture state advanced by buttons / `window` hooks —
 * no Firebase, auth or router is involved, exactly like the mentory
 * wizard fixture. The Playwright spec drives it via real typing, clicks
 * and scroll gestures.
 */

interface FixtureMessage {
  id: string;
  senderId: string;
  content: string;
}

const ME = 'me';
const THEM = 'them';

const initialMessages: FixtureMessage[] = Array.from({ length: 30 }, (_, i) => ({
  id: `seed-${i + 1}`,
  senderId: i % 3 === 2 ? ME : THEM,
  content: `Seed message ${i + 1}`,
}));

const secondChatMessages: FixtureMessage[] = Array.from({ length: 25 }, (_, i) => ({
  id: `second-${i + 1}`,
  senderId: i % 4 === 3 ? ME : THEM,
  content: `Second chat message ${i + 1}`,
}));

let counter = 0;
const nextId = () => `fixture-${++counter}`;

function ChatFixture() {
  const [messages, setMessages] = useState<FixtureMessage[]>(initialMessages);
  const [activeChatId, setActiveChatId] = useState<string | null>('chat-a');
  const [inputValue, setInputValue] = useState('');

  const {
    messagesScrollRef,
    messagesEndRef,
    textareaRef,
    handleMessagesScroll,
    handleComposerFocus,
  } = useChatScrollAndComposer<FixtureMessage>({
    messages,
    activeChatId,
    currentUserId: ME,
    getSenderId: (message) => message.senderId,
    composerValue: inputValue,
  });

  const append = (senderId: string, content: string) =>
    setMessages((prev) => [...prev, { id: nextId(), senderId, content }]);

  const send = () => {
    const content = inputValue.trim();
    if (!content) return;
    append(ME, content);
    setInputValue('');
  };

  // Test-only hooks so the spec can simulate an incoming message or a
  // conversation switch without reaching into React internals.
  (window as unknown as Record<string, unknown>).__chatE2E = {
    receive: (content = 'Incoming fixture message') => append(THEM, content),
    switchChat: () => {
      setActiveChatId('chat-b');
      setMessages(secondChatMessages);
    },
    reset: () => {
      setActiveChatId('chat-a');
      setMessages(initialMessages);
      setInputValue('');
    },
  };

  return (
    <div
      data-testid="chat-shell"
      className="flex h-[100dvh] max-h-[100dvh] overflow-hidden bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100"
      style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif' }}
    >
      <main className="flex flex-1 min-w-0 min-h-0 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/[0.06] px-4 dark:border-white/10">
          <h1 className="text-[15px] font-semibold">Fixture conversation</h1>
          <span data-testid="active-chat">{activeChatId}</span>
        </header>

        <div
          ref={messagesScrollRef}
          data-testid="messages-scroll"
          onScroll={handleMessagesScroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2 sm:px-4"
        >
          {messages.map((message) => {
            const isMe = message.senderId === ME;
            return (
              <div
                key={message.id}
                data-testid={isMe ? 'message-sent' : 'message-received'}
                className={`mt-2 flex ${isMe ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[78%] rounded-[18px] px-3.5 py-2 text-[15px] leading-[1.35] ${
                    isMe
                      ? 'bg-emerald-600 text-white'
                      : 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100'
                  }`}
                >
                  {message.content}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        <footer className="shrink-0 border-t border-black/[0.06] bg-white px-3 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 dark:border-white/10 dark:bg-neutral-950 sm:px-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="mx-auto flex w-full max-w-[900px] items-end gap-1.5"
          >
            <div className="flex min-w-0 flex-1 items-end gap-0.5 rounded-[24px] border border-black/[0.04] bg-neutral-100 px-1.5 py-1 dark:border-white/[0.06] dark:bg-neutral-800">
              <textarea
                ref={textareaRef}
                data-testid="composer-input"
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                onFocus={handleComposerFocus}
                rows={1}
                placeholder="Message…"
                aria-label="Message"
                className="max-h-[120px] min-w-0 flex-1 resize-none border-none bg-transparent px-1.5 py-2 text-[16px] leading-5 outline-none placeholder:text-neutral-400 focus:outline-none focus:ring-0"
                style={{ fontFamily: 'inherit' }}
              />
            </div>
            {inputValue.trim() ? (
              <button
                type="submit"
                aria-label="Send message"
                className="h-10 w-10 shrink-0 rounded-full bg-emerald-600 p-0 text-white transition-all duration-150 ease-out active:scale-95"
              >
                ➤
              </button>
            ) : (
              <button
                type="button"
                aria-label="Voice input"
                className="h-10 w-10 shrink-0 rounded-full text-neutral-500 transition-all duration-150 ease-out"
              >
                🎙
              </button>
            )}
          </form>
        </footer>
      </main>

      {/* Fixture controls (not part of the chat UI under test). */}
      <div className="flex shrink-0 flex-col gap-2 border-l border-black/[0.06] p-3 dark:border-white/10">
        <button type="button" data-testid="fixture-receive" onClick={() => append(THEM, 'Incoming fixture message')}>
          Receive message
        </button>
        <button
          type="button"
          data-testid="fixture-switch"
          onClick={() => {
            setActiveChatId('chat-b');
            setMessages(secondChatMessages);
          }}
        >
          Switch conversation
        </button>
        <button
          type="button"
          data-testid="fixture-reset"
          onClick={() => {
            setActiveChatId('chat-a');
            setMessages(initialMessages);
            setInputValue('');
          }}
        >
          Reset fixture
        </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChatFixture />
  </StrictMode>,
);
