import { useState, useEffect, useRef, Fragment } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Search,
  Send,
  MoreVertical,
  Paperclip,
  Smile,
  Menu,
  X,
  Loader2,
  UserPlus,
  Settings,
  Trash2,
  Info,
  MessageSquare,
  Plus,
  FileText,
  Download,
  Pin,
  Mic
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { 
  listenToUserChats, 
  listenToMessages, 
  sendMessage, 
  sendMessageWithFile,
  searchUsers, 
  getOrCreateChat,
  deleteChat,
  markChatAsRead,
  type ChatContact 
} from '@/services/chatService';
import { db } from '@/lib/firebase';
import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { SEO } from '@/components/SEO';
import UnifiedMediaViewer, { type UnifiedMediaItem } from '@/components/UnifiedMediaViewer';
import type { SharedContent } from '@/types';
import { uploadChatFile, getFileType } from '@/services/fileUploadService';
import type { Chat as ChatType, Message } from '@/types';
import type { ChatSettings as ChatSettingsType } from '@/types/chat';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { ViewUserProfile } from '@/components/ViewUserProfile';
import { ChatSettingsEnhanced } from '@/components/ChatSettingsEnhanced';
import { EmojiPicker } from '@/components/EmojiPicker';
import { DeleteChatConfirmation } from '@/components/DeleteChatConfirmation';
import { groupMessagesByDate } from '@/lib/dateUtils';
import { DateSeparator } from '@/components/DateSeparator';

export default function Chat() {
  const { currentUser, userData } = useAuth();
  const { chatId: chatIdParam } = useParams<{ chatId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sharedMessage = searchParams.get('share');
  const sharedMetadataParam = searchParams.get('shareMeta');
  const [sharedContent, setSharedContent] = useState<SharedContent | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<UnifiedMediaItem | null>(null);
  const [chats, setChats] = useState<ChatType[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatType | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth >= 1024);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [chatFilter, setChatFilter] = useState('');
  const [searchResults, setSearchResults] = useState<ChatContact[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetry, setSearchRetry] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messagesLoading, setMessagesLoading] = useState(false);
  
  // New feature states
  const [viewProfileUserId, setViewProfileUserId] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{isOpen: boolean; chatId?: string; chatTitle?: string}>({
    isOpen: false
  });
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Voice recording state
  const [isRecording] = useState(false);
  
  // Profile pictures cache
  const [profilePictures, setProfilePictures] = useState<Record<string, string>>({});

  // Chat settings state
  const [chatSettings, setChatSettings] = useState<ChatSettingsType>({
    theme: 'light',
    wallpaper: '',
    wallpaperType: 'color',
    fontStyle: 'normal',
    fontSize: 14,
    notificationsEnabled: true,
    muteNotifications: false,
    encryptionEnabled: false,
    dataProtectionEnabled: false,
  });
  
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
    const switchedChat = activeChatRef.current !== (selectedChat?.id ?? null);
    activeChatRef.current = selectedChat?.id ?? null;
    const last = messages[messages.length - 1];
    const mine = !!currentUser && last.senderId === currentUser.uid;
    if (switchedChat || mine || nearBottomRef.current) {
      scrollToBottom(switchedChat ? 'auto' : 'smooth');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, selectedChat?.id, currentUser?.uid]);

  // Grow the composer up to ~5 lines, then scroll inside it.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    el.style.overflowY = el.scrollHeight > 120 ? 'auto' : 'hidden';
  }, [messageInput]);

  // Listen to user's chats (+ honor /chat/:chatId deep links)
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribe = listenToUserChats(currentUser.uid, (updatedChats) => {
      setChats(updatedChats);
      setChatError(null);
      setLoading(false);

      if (chatIdParam) {
        const target = updatedChats.find(c => c.id === chatIdParam);
        if (target && selectedChat?.id !== target.id) {
          setSelectedChat(target);
        }
      }
    }, (error) => {
      console.error('Unable to load chats:', error);
      setChatError('Chats are temporarily unavailable. Refresh after the latest access rules finish deploying.');
      setLoading(false);
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, chatIdParam]);

  // Fetch profile pictures for chat participants
  useEffect(() => {
    if (!currentUser || chats.length === 0) return;
    let cancelled = false;
    const fetchProfiles = async () => {
      const { getDoc, doc: docFn } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase');
      if (cancelled) return;
      const uniqueIds = new Set<string>();
      chats.forEach(chat => {
        chat.participants.forEach(id => {
          if (id !== currentUser.uid) uniqueIds.add(id);
        });
      });
      const newPictures: Record<string, string> = {};
      for (const uid of uniqueIds) {
        if (profilePictures[uid]) continue;
        try {
          const snap = await getDoc(docFn(db, 'users', uid));
          if (snap.exists()) {
            const data = snap.data();
            const pic = data.profilePicture || data.profileImageUrl || '';
            if (pic) newPictures[uid] = pic;
          }
        } catch {
          // silently skip
        }
      }
      if (!cancelled && Object.keys(newPictures).length > 0) {
        setProfilePictures(prev => ({ ...prev, ...newPictures }));
      }
    };
    fetchProfiles();
    return () => { cancelled = true; };
  }, [currentUser, chats, profilePictures]);

  // Selecting a conversation updates the URL (shareable deep link) and marks it read
  const openChat = (chat: ChatType) => {
    setSelectedChat(chat);
    navigate(`/chat/${chat.id}`, { replace: true });
    if (currentUser) {
      markChatAsRead(chat.id, currentUser.uid);
    }
    if (window.innerWidth < 1024) setIsSidebarOpen(false);
  };

  // Product shares arrive through an exact chat deep link and are placed in the composer.
  useEffect(() => {
    if (selectedChat && sharedMessage) setMessageInput(sharedMessage);
    if (!sharedMetadataParam) { setSharedContent(null); return; }
    try {
      const parsed = JSON.parse(sharedMetadataParam) as SharedContent;
      if (parsed?.id && parsed?.title && parsed?.type) setSharedContent(parsed);
    } catch { setSharedContent(null); }
  }, [selectedChat?.id, sharedMessage, sharedMetadataParam]);

  // Listen to messages when a chat is selected (+ keep read receipts fresh)
  useEffect(() => {
    if (!selectedChat) {
      setMessages([]);
      setMessagesLoading(false);
      setMessageError(null);
      return;
    }

    setMessagesLoading(true);
    setMessageError(null);
    const unsubscribe = listenToMessages(selectedChat.id, (updatedMessages) => {
      setMessages(updatedMessages);
      setMessagesLoading(false);
      setMessageError(null);
      if (currentUser && updatedMessages.some(m => !(m.readBy || []).includes(currentUser.uid))) {
        markChatAsRead(selectedChat.id, currentUser.uid);
      }
    }, () => {
      setMessagesLoading(false);
      setMessageError('This conversation could not be loaded. Check your access and connection, then reopen it.');
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChat?.id, currentUser]);

  // Handle user search
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      const normalizedTerm = searchTerm.trim();
      if (normalizedTerm.length >= 2 && currentUser) {
        setIsSearching(true);
        setSearchError(null);
        setSearchResults([]);
        try {
          const results = await searchUsers(normalizedTerm, currentUser.uid);
          setSearchResults(results);
        } catch (error) {
          console.error('Failed to search users:', error);
          setSearchResults([]);
          const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
          setSearchError(
            code === 'permission-denied'
              ? 'Your account cannot access the user directory. Please sign in again.'
              : code === 'unavailable'
                ? 'The user directory could not be reached. Check your connection and try again.'
                : code === 'failed-precondition'
                  ? 'The user directory needs a Firestore index update. Please try again after deployment.'
                  : 'The real user directory could not be loaded. Try again in a moment.',
          );
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
        setSearchError(null);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, currentUser, searchRetry]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!messageInput.trim() || !selectedChat || !currentUser) return;

    const content = messageInput.trim();
    setMessageInput('');
    
    try {
      await sendMessage(
        selectedChat.id, 
        currentUser.uid, 
        userData?.fullName || 'Me', 
        content,
        false,
        sharedContent || undefined,
      );
      setSharedContent(null);
    } catch {
      toast.error('Failed to send message');
      setMessageInput(content); // Restore input on failure
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedChat || !currentUser || !userData) return;

    setUploadingFile(true);
    setUploadProgress(0);

    try {
      const downloadURL = await uploadChatFile(
        file,
        selectedChat.id,
        (progress) => {
          setUploadProgress(progress.progress);
        }
      );

      await sendMessageWithFile(
        selectedChat.id,
        currentUser.uid,
        userData.fullName || 'Me',
        file.name,
        downloadURL,
        file.name,
        getFileType(downloadURL)
      );

      toast.success('File sent successfully!');
    } catch (error) {
      toast.error('Failed to upload file');
    } finally {
      setUploadingFile(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleStartChat = async (contact: ChatContact) => {
    if (!currentUser || !userData) return;

    try {
      const chatId = await getOrCreateChat(
        currentUser.uid,
        contact.uid,
        userData,
        contact
      );
      
      const chat = chats.find(c => c.id === chatId);
      if (chat) {
        openChat(chat);
      } else {
        toast.success('Starting new chat...');
      }

      setIsSearchOpen(false);
      setSearchTerm('');
    } catch {
      toast.error('Failed to start chat');
    }
  };

  const handleDeleteChat = async () => {
    if (!deleteConfirmation.chatId) return;

    try {
      await deleteChat(deleteConfirmation.chatId);
      toast.success('Chat deleted successfully');
      setSelectedChat(null);
      setDeleteConfirmation({ isOpen: false });
    } catch (error) {
      toast.error('Failed to delete chat');
    }
  };

  const handleViewProfile = () => {
    if (!selectedChat || !currentUser) return;
    const otherId = selectedChat.participants.find(id => id !== currentUser.uid);
    if (otherId) {
      setViewProfileUserId(otherId);
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    setMessageInput(prev => prev + emoji);
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getOtherParticipantName = (chat: ChatType) => {
    if (!currentUser) return 'Unknown';
    const otherId = chat.participants.find(id => id !== currentUser.uid);
    return otherId ? chat.participantNames[otherId] : 'Unknown';
  };

  const getOtherParticipantRole = (chat: ChatType) => {
    if (!currentUser) return 'student';
    const otherId = chat.participants.find(id => id !== currentUser.uid);
    return otherId ? chat.participantRoles[otherId] : 'student';
  };

  // Get wallpaper style
  const getWallpaperStyle = (): React.CSSProperties => {
    if (!chatSettings.wallpaper) return {};

    if (chatSettings.wallpaperType === 'image') {
      return {
        backgroundImage: `url(${chatSettings.wallpaper})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      };
    } else if (chatSettings.wallpaperType === 'gradient') {
      return {
        background: chatSettings.wallpaper,
      };
    } else {
      return {
        backgroundColor: chatSettings.wallpaper,
      };
    }
  };

  if (loading) {
    return (
    <div className="flex items-center justify-center h-[100dvh] bg-white dark:bg-neutral-950">
      <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
    </div>
  );
}

  // Filter and sort chats (pinned chats first)
  const sortedChats = chats
    .filter(chat => {
      if (!chatFilter) return true;
      const otherName = getOtherParticipantName(chat).toLowerCase();
      const lastMsg = (chat.lastMessage?.content || '').toLowerCase();
      return otherName.includes(chatFilter.toLowerCase()) || lastMsg.includes(chatFilter.toLowerCase());
    })
    .sort((a, b) => {
      const aPinned = a.pinnedBy?.includes(currentUser?.uid || '') ? 1 : 0;
      const bPinned = b.pinnedBy?.includes(currentUser?.uid || '') ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  const getUnreadCount = (chat: ChatType): number => {
    if (!currentUser) return 0;
    return chat.unreadCounts?.[currentUser.uid] || 0;
  };

  const handleTogglePin = async (chat: ChatType, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    const isPinned = chat.pinnedBy?.includes(currentUser.uid);
    try {
      const chatRef = doc(db, 'chats', chat.id);
      await updateDoc(chatRef, {
        pinnedBy: isPinned ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
      });
      toast.success(isPinned ? 'Chat unpinned' : 'Chat pinned');
    } catch (err) {
      console.error('Error toggling pin:', err);
      toast.error('Failed to update pin state');
    }
  };

  const handleVoiceInput = () => {
    toast.info('Voice input is not supported in this browser environment.');
  };

  // Group messages by date
  const messageGroups = groupMessagesByDate(messages);

  return (
    <>
      <SEO title="Chats" description="Chat with teachers, students and school teams on Liverton Learning." noIndex />
    <div
      className="liv-chat-page flex h-[100dvh] max-h-[100dvh] overflow-hidden relative bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100"
      style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif' }}
    >

      {/* Sidebar - Chat List */}
      <aside 
        className={`
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          liv-chat-sidebar fixed inset-y-0 left-0 z-30 w-[300px] max-w-[85vw] shrink-0 lg:relative lg:translate-x-0
          bg-white dark:bg-neutral-950 border-r border-black/[0.06] dark:border-white/10
          transition-transform duration-200 ease-out flex flex-col
        `}
      >
        {/* Sidebar Header */}
        <div className="liv-chat-sidebar-header px-4 h-14 shrink-0 border-b border-black/[0.06] dark:border-white/10 flex items-center justify-between">
          <h1 className="text-[17px] font-semibold">Chat</h1>
          <div className="flex gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setIsSearchOpen(true)}
              className="rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
            >
              <UserPlus className="w-5 h-5" />
            </Button>
            <Button 
              variant="ghost" 
              size="icon" 
              className="lg:hidden rounded-full"
              onClick={() => setIsSidebarOpen(false)}
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Search/Filter */}
        <div className="p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search chats..."
              value={chatFilter}
              onChange={(e) => setChatFilter(e.target.value)}
              className="pl-10 bg-neutral-100 dark:bg-neutral-800/80 border-none rounded-full h-9 text-[15px]"
            />
            {chatFilter && (
              <button
                onClick={() => setChatFilter('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {chatError && <div className="mx-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">{chatError}</div>}

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto">
          {chats.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>No conversations yet</p>
              <Button 
                variant="link" 
                onClick={() => setIsSearchOpen(true)}
                className="mt-2 text-emerald-500 font-bold"
              >
                Start a new chat
              </Button>
            </div>
          ) : sortedChats.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              <p>No chats match "{chatFilter}"</p>
            </div>
          ) : (
            sortedChats.map((chat) => {
              const unread = getUnreadCount(chat);
              const isPinned = chat.pinnedBy?.includes(currentUser?.uid || '');
              return (
                <button
                  key={chat.id}
                  onClick={() => openChat(chat)}
                  className={`
                    w-full px-3 py-2.5 flex items-center gap-3 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors duration-150 relative group
                    ${selectedChat?.id === chat.id ? 'bg-neutral-100 dark:bg-white/10' : ''}
                  `}
                >
                  <Avatar className="w-11 h-11 shrink-0">
                    {(() => {
                      const otherId = chat.participants.find(id => id !== currentUser?.uid);
                      const pic = otherId ? profilePictures[otherId] : '';
                      return pic ? <AvatarImage src={pic} alt={getOtherParticipantName(chat)} className="object-cover" /> : null;
                    })()}
                    <AvatarFallback className="bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 font-medium">
                      {getInitials(getOtherParticipantName(chat))}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 text-left min-w-0">
                    <div className="flex justify-between items-baseline mb-1">
                      <h3 className="font-semibold truncate pr-6">{getOtherParticipantName(chat)}</h3>
                      <span className={`text-xs ${unread > 0 ? 'text-emerald-500 font-bold' : 'text-gray-500'}`}>
                        {chat.updatedAt ? new Date(chat.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm truncate ${unread > 0 ? 'text-gray-900 dark:text-white font-medium' : 'text-gray-500'}`}>
                        {chat.lastMessage?.content || 'No messages yet'}
                      </p>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {isPinned && (
                          <Pin className="w-3.5 h-3.5 text-amber-500 fill-current" />
                        )}
                        {unread > 0 && (
                          <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Absolute pin action button visible on hover/focus */}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => handleTogglePin(chat, e)}
                    className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 hover:bg-slate-100 dark:hover:bg-white/10 rounded-full"
                    title={isPinned ? "Unpin conversation" : "Pin conversation"}
                  >
                    <Pin className={`w-3.5 h-3.5 ${isPinned ? 'text-amber-500 fill-current' : 'text-slate-400'}`} />
                  </Button>
                </button>
              );
            })
          )}
        </div>

        {/* Elegant Bottom Actions within Chat Sidebar */}
        <div className="p-3 border-t border-black/[0.06] dark:border-white/10 flex flex-col gap-1 text-[13px] shrink-0">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="w-full text-left px-3 py-2 hover:bg-slate-200/50 dark:hover:bg-white/10 rounded-xl flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Settings className="w-4 h-4 text-emerald-500" />
            Chat Settings
          </button>
          {selectedChat && (
            <button
              onClick={() => setDeleteConfirmation({
                isOpen: true,
                chatId: selectedChat.id,
                chatTitle: getOtherParticipantName(selectedChat)
              })}
              className="w-full text-left px-3 py-2 hover:bg-red-500/10 text-red-500 rounded-xl flex items-center gap-2 font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Conversation
            </button>
          )}
        </div>
      </aside>

      {/* Sidebar Overlay for Mobile */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-15 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {selectedChat ? (
          <>
            {/* Chat Header */}
            <header className="liv-chat-header shrink-0 h-14 px-3 sm:px-4 border-b border-black/[0.06] dark:border-white/10 flex items-center justify-between bg-white dark:bg-neutral-950">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-slate-600 dark:text-slate-300"
                  onClick={() => setIsSidebarOpen(prev => !prev)}
                >
                  <Menu className="w-5 h-5" />
                </Button>
                <div
                  className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={handleViewProfile}
                  title="Click to view profile"
                >
                  <Avatar className="w-10 h-10">
                    {(() => {
                      const otherId = selectedChat.participants.find(id => id !== currentUser?.uid);
                      const pic = otherId ? profilePictures[otherId] : '';
                      return pic ? <AvatarImage src={pic} alt={getOtherParticipantName(selectedChat)} className="object-cover" /> : null;
                    })()}
                    <AvatarFallback className="bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                      {getInitials(getOtherParticipantName(selectedChat))}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h2 className="font-semibold text-[15px] leading-tight truncate">{getOtherParticipantName(selectedChat)}</h2>
                    <span className="text-xs text-neutral-500 capitalize">{getOtherParticipantRole(selectedChat).replace('_', ' ')}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-full text-slate-600 dark:text-slate-300"><MoreVertical className="w-5 h-5" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem className="gap-2" onClick={handleViewProfile}>
                      <Info className="w-4 h-4" /> View Profile
                    </DropdownMenuItem>
                    <DropdownMenuItem className="gap-2" onClick={() => setIsSettingsOpen(true)}>
                      <Settings className="w-4 h-4" /> Chat Settings
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="gap-2 text-red-600"
                      onClick={() => setDeleteConfirmation({
                        isOpen: true,
                        chatId: selectedChat.id,
                        chatTitle: getOtherParticipantName(selectedChat)
                      })}
                    >
                      <Trash2 className="w-4 h-4" /> Delete Chat
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>

            {/* Messages: the only scrolling region */}
            <div
              ref={messagesScrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              }}
              className="liv-chat-messages flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-4 py-2"
              style={getWallpaperStyle()}
            >
              {messagesLoading && <p className="py-8 text-center text-sm text-neutral-500" role="status">Loading conversation…</p>}
              {messageError && <p className="py-8 text-center text-sm text-amber-700 dark:text-amber-300" role="alert">{messageError}</p>}
              {!messagesLoading && !messageError && messages.length === 0 && <p className="py-8 text-center text-sm text-neutral-500">No messages yet. Start the conversation below.</p>}
              {!messageError && messageGroups.map((group, groupIdx) => (
                <Fragment key={`${group.dateLabel}-${groupIdx}`}>
                  <DateSeparator dateLabel={group.dateLabel} />
                  {group.messages.map((msg, idx) => {
                    const isMe = msg.senderId === currentUser?.uid;
                    const prev = idx > 0 ? group.messages[idx - 1] : null;
                    const next = idx < group.messages.length - 1 ? group.messages[idx + 1] : null;
                    const sameAsPrev = prev?.senderId === msg.senderId;
                    const sameAsNext = next?.senderId === msg.senderId;
                    const hasAttachment = msg.attachments && msg.attachments.length > 0;
                    const otherId = selectedChat.participants.find(id => id !== currentUser?.uid);
                    const otherPic = otherId ? profilePictures[otherId] : '';
                    const time = msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

                    return (
                      <Fragment key={msg.id || idx}>
                        <div className={`liv-msg-in flex items-end gap-1.5 ${sameAsPrev ? 'mt-0.5' : 'mt-2'} ${isMe ? 'justify-end' : 'justify-start'}`}>
                          {!isMe && (sameAsNext ? (
                            <span className="w-7 shrink-0" aria-hidden="true" />
                          ) : (
                            <Avatar className="w-7 h-7 shrink-0">
                              {otherPic ? <AvatarImage src={otherPic} alt="" className="object-cover" /> : null}
                              <AvatarFallback className="bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 text-[10px] font-medium">
                                {getInitials(getOtherParticipantName(selectedChat))}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          <div
                            className={`max-w-[78%] sm:max-w-[65%] lg:max-w-[60%] rounded-[18px] px-3.5 py-2 ${isMe ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100'}`}
                            style={{
                              fontSize: `${chatSettings.fontSize}px`,
                              fontStyle: chatSettings.fontStyle.includes('italic') ? 'italic' : 'normal',
                              fontWeight: chatSettings.fontStyle.includes('bold') ? 'bold' : 'normal',
                            }}
                          >
                            {hasAttachment && (
                              <div className="mb-1.5 space-y-1.5">
                                {msg.attachments?.map((attachment, attIdx) => (
                                  <div key={attIdx} className="overflow-hidden rounded-[14px]">
                                    {attachment.type === 'image' ? (
                                      <a href={attachment.url} target="_blank" rel="noopener noreferrer" className="block cursor-pointer">
                                        <img
                                          src={attachment.url}
                                          alt="Shared media"
                                          className="w-full max-h-80 object-cover rounded-[14px] hover:scale-[1.01] transition-transform duration-200"
                                        />
                                      </a>
                                    ) : (
                                      <div className={`flex items-center gap-2 p-2 rounded-[12px] ${isMe ? 'bg-white/15' : 'bg-black/[0.05] dark:bg-white/10'}`}>
                                        <FileText className="w-5 h-5 flex-shrink-0" />
                                        <span className="text-xs font-medium truncate flex-1">{attachment.name}</span>
                                        <a
                                          href={attachment.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1 rounded transition-colors"
                                        >
                                          <Download className="w-4 h-4" />
                                        </a>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {msg.content && <p className="whitespace-pre-wrap break-words leading-[1.35]">{msg.content}</p>}
                          </div>
                        </div>
                        {!sameAsNext && time && (
                          <p className={`text-[11px] leading-none text-neutral-400 mt-1 ${isMe ? 'text-right' : 'pl-9'}`}>{time}</p>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
              <div ref={messagesEndRef} />
            </div>
            <UnifiedMediaViewer item={selectedMedia} open={Boolean(selectedMedia)} onOpenChange={open => { if (!open) setSelectedMedia(null); }} />

            {/* Upload Progress */}
            {uploadingFile && (
              <div className="shrink-0 px-4 py-2 border-t border-black/[0.06] dark:border-white/10 flex items-center gap-3">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-neutral-600 dark:text-neutral-300">Uploading file…</p>
                  <div className="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-1 mt-1 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-1 rounded-full transition-all duration-200 ease-out"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
                <span className="text-xs text-neutral-500 shrink-0">{Math.round(uploadProgress)}%</span>
              </div>
            )}

            {/* Composer: pinned to the bottom, flat pill input */}
            <footer className="shrink-0 px-3 sm:px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] bg-white dark:bg-neutral-950 border-t border-black/[0.06] dark:border-white/10">
              <form onSubmit={handleSendMessage} className="flex items-end gap-1.5 max-w-[900px] mx-auto w-full">
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileUpload}
                  className="hidden"
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                />
                <div className="flex flex-1 min-w-0 items-end gap-0.5 rounded-[24px] bg-neutral-100 dark:bg-neutral-800 px-1.5 py-1 border border-black/[0.04] dark:border-white/[0.06] focus-within:border-neutral-300 dark:focus-within:border-white/20 transition-colors duration-150">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 rounded-full text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-100 hover:bg-black/[0.05] dark:hover:bg-white/10"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile}
                    title="Attach file"
                    aria-label="Attach file"
                  >
                    <Paperclip className="w-5 h-5" />
                  </Button>
                  <div className="relative shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 rounded-full text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-100 hover:bg-black/[0.05] dark:hover:bg-white/10"
                      onClick={() => setIsEmojiPickerOpen(!isEmojiPickerOpen)}
                      title="Add emoji"
                      aria-label="Add emoji"
                    >
                      <Smile className="w-5 h-5" />
                    </Button>
                    {isEmojiPickerOpen && (
                      <div className="absolute bottom-12 left-0 z-50">
                        <EmojiPicker
                          onEmojiSelect={handleEmojiSelect}
                          onClose={() => setIsEmojiPickerOpen(false)}
                        />
                      </div>
                    )}
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage(e);
                      }
                    }}
                    onFocus={() => setTimeout(() => scrollToBottom('auto'), 250)}
                    rows={1}
                    placeholder="Message…"
                    aria-label="Message"
                    className="liv-chat-textarea flex-1 min-w-0 max-h-[120px] bg-transparent resize-none border-none outline-none px-1.5 py-2 text-[16px] leading-5 placeholder:text-neutral-400 focus:outline-none focus:ring-0"
                    style={{ fontFamily: 'inherit' }}
                  />
                </div>
                {messageInput.trim() ? (
                  <Button
                    type="submit"
                    disabled={uploadingFile}
                    size="icon"
                    aria-label="Send message"
                    className="liv-chat-send h-10 w-10 shrink-0 rounded-full p-0 bg-emerald-600 hover:bg-emerald-500 text-white transition-all duration-150 ease-out active:scale-95"
                  >
                    <Send className="w-5 h-5" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleVoiceInput}
                    disabled={uploadingFile}
                    aria-label="Voice input"
                    title="Voice input"
                    className={`h-10 w-10 shrink-0 rounded-full transition-all duration-150 ease-out ${isRecording ? 'text-red-500 animate-pulse bg-red-500/10' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-100 hover:bg-black/[0.05] dark:hover:bg-white/10'}`}
                  >
                    <Mic className="w-5 h-5" />
                  </Button>
                )}
              </form>
            </footer>
          </>
        ) : (
          <div className="liv-chat-empty flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageSquare className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mb-4" />
            <h2 className="text-xl font-semibold mb-2">Your Chat</h2>
            <p className="text-neutral-500 max-w-xs mb-6">
              Select a conversation from the sidebar or start a new one to begin chatting.
            </p>
            <Button 
              onClick={() => setIsSearchOpen(true)}
              className="rounded-full px-6 bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors duration-150"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Conversation
            </Button>
            <Button 
              variant="ghost" 
              className="lg:hidden mt-4"
              onClick={() => setIsSidebarOpen(true)}
            >
              Show Conversations
            </Button>
          </div>
        )}
      </main>

      {/* New Chat Search Modal */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 w-full max-w-md rounded-[20px] shadow-lg overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-lg font-bold">New Chat</h3>
              <Button variant="ghost" size="icon" onClick={() => { setIsSearchOpen(false); setSearchTerm(''); setSearchResults([]); setSearchError(null); }} className="rounded-full">
                <X className="w-5 h-5" />
              </Button>
            </div>
            <div className="p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input 
                  autoFocus
                  placeholder="Search by name, username, or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-gray-100 dark:bg-gray-800 border-none rounded-xl"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {isSearching ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                </div>
              ) : searchResults.length > 0 ? (
                searchResults.map((user) => (
                  <button
                    key={user.uid}
                    onClick={() => handleStartChat(user)}
                    className="w-full p-3 flex items-center gap-3 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors text-left"
                  >
                    <Avatar className="w-10 h-10">
                      <AvatarFallback className="bg-blue-100 text-blue-600">
                        {getInitials(user.fullName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{user.fullName}</p>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 truncate">{user.username ? `@${user.username}` : 'Username not set'}</p>
                      <p className="text-xs text-gray-500 capitalize truncate">{user.role.replace('_', ' ')} • {user.email || 'No email on file'}</p>
                    </div>
                  </button>
                ))
              ) : searchError ? (
                <div className="text-center py-8 px-5 text-gray-500">
                  <p>{searchError}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setSearchRetry(prev => prev + 1)}>Try again</Button>
                </div>
              ) : searchTerm.trim().length >= 2 ? (
                <p className="text-center py-8 text-gray-500">No real users found for “{searchTerm.trim()}”. Try the full name, username, or email.</p>
              ) : (
                <p className="text-center py-8 text-gray-500 text-sm">Type at least 2 characters of a name, username, or email to search</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* View Profile Modal */}
      {viewProfileUserId && (
        <ViewUserProfile
          userId={viewProfileUserId}
          onClose={() => setViewProfileUserId(null)}
        />
      )}

      {/* Chat Settings Modal */}
      {isSettingsOpen && (
        <ChatSettingsEnhanced
          currentSettings={chatSettings}
          onSettingsChange={setChatSettings}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* Delete Chat Confirmation */}
      <DeleteChatConfirmation
        isOpen={deleteConfirmation.isOpen}
        chatTitle={deleteConfirmation.chatTitle || ''}
        onConfirm={handleDeleteChat}
        onCancel={() => setDeleteConfirmation({ isOpen: false })}
      />
    </div>
    </>
  );
}
