import { useEffect, useRef } from 'react';

/**
 * Scroll + composer behaviour for the chat screen.
 *
 * Extracted from the chat page so the exact production logic can be driven
 * by the Playwright e2e fixture (e2e/chat-scroll-composer.tsx) without
 * mounting Firebase/auth/router.
 *
 * Behaviour contract:
 * - Only the message list scrolls; the page itself never moves.
 * - On a conversation switch the list jumps straight to the latest message.
 * - A new message from the other person scrolls smoothly only when the
 *   reader is already near the bottom (they are not yanked away from
 *   history they are reading).
 * - A new message from the current user always scrolls to the bottom.
 * - The composer textarea auto-grows up to `maxComposerHeight` (~5 lines),
 *   then scrolls internally.
 */

export const CHAT_COMPOSER_MAX_HEIGHT = 120;

interface UseChatScrollAndComposerOptions<TMessage> {
  /** Messages currently shown, oldest first. */
  messages: TMessage[];
  /** Id of the open conversation, or null when none is open. */
  activeChatId: string | null;
  /** Uid of the signed-in user, used to detect own messages. */
  currentUserId: string | undefined;
  /** Sender id of a message. */
  getSenderId: (message: TMessage) => string | undefined;
  /** Current composer text, used to auto-grow the textarea. */
  composerValue: string;
  /** Cap for the auto-grown textarea height in px (default 120 ≈ 5 lines). */
  maxComposerHeight?: number;
}

export function useChatScrollAndComposer<TMessage>({
  messages,
  activeChatId,
  currentUserId,
  getSenderId,
  composerValue,
  maxComposerHeight = CHAT_COMPOSER_MAX_HEIGHT,
}: UseChatScrollAndComposerOptions<TMessage>) {
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nearBottomRef = useRef(true);
  const activeChatRef = useRef<string | null>(null);

  // Scroll only the message list (never the page) to the latest message.
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = messagesScrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior });
    else messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (!messages.length) return;
    const switchedChat = activeChatRef.current !== (activeChatId ?? null);
    activeChatRef.current = activeChatId ?? null;
    const last = messages[messages.length - 1];
    const mine = !!currentUserId && getSenderId(last) === currentUserId;
    if (switchedChat || mine || nearBottomRef.current) {
      scrollToBottom(switchedChat ? 'auto' : 'smooth');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, activeChatId, currentUserId]);

  // Grow the composer up to the cap, then scroll inside it.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxComposerHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxComposerHeight ? 'auto' : 'hidden';
  }, [composerValue, maxComposerHeight]);

  // Keep the near-bottom flag in sync as the reader scrolls the list.
  const handleMessagesScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  // After the virtual keyboard opens, settle back at the latest message.
  const handleComposerFocus = () => {
    window.setTimeout(() => scrollToBottom('auto'), 250);
  };

  return {
    messagesScrollRef,
    messagesEndRef,
    textareaRef,
    nearBottomRef,
    scrollToBottom,
    handleMessagesScroll,
    handleComposerFocus,
  };
}
