import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, BriefcaseBusiness, HeartHandshake, Menu, MessageCircle, Moon, Search, Sparkles, Sun, Users, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import './landing.css';

type Pillar = { name: string; eyebrow: string; description: string; route: string; image: string; imageAlt: string; tone: string; icon: typeof HeartHandshake; terms: string };
const pillars: Pillar[] = [
  { name: 'Mentory', eyebrow: 'Human guidance', description: 'Find a mentor, set shared goals, and keep the conversation moving in a private workspace.', route: '/mentory', image: '/images/golearn-mentory.webp', imageAlt: 'Learners working together around a laptop', tone: 'mentory', icon: HeartHandshake, terms: 'mentor mentoring guidance goals people' },
  { name: 'Hanna', eyebrow: 'Your AI learning partner', description: 'Ask questions, shape ideas, and plan your next step with a dedicated AI conversation.', route: '/features/hanna-ai', image: '/images/golearn-learning.webp', imageAlt: 'Students learning together in a classroom', tone: 'hanna', icon: Sparkles, terms: 'hanna ai study writing planning assistant' },
  { name: 'Projects', eyebrow: 'Ideas into action', description: 'Organize a team, plan tasks, and build something real together.', route: '/features/liv-teams', image: '/images/golearn-community.webp', imageAlt: 'Learners sharing ideas in a university library', tone: 'projects', icon: BriefcaseBusiness, terms: 'projects build make tasks collaboration team' },
  { name: 'Liv Fund', eyebrow: 'Opportunity for impact', description: 'Discover project-linked campaigns and support promising work through Liv Fund.', route: '/features/liv-fund', image: '/images/golearn-mentory.webp', imageAlt: 'A group of people collaborating on a shared idea', tone: 'fund', icon: Sparkles, terms: 'liv fund funding campaign contribute opportunity impact' },
];
const chat = { name: 'Chat System', description: 'Talk directly with another person or keep a group conversation going. Human messages stay in their own space, separate from Hanna AI.', route: '/chat', image: '/images/golearn-community.webp', imageAlt: 'People working together in a learning community' };
const links = [...pillars.map(p => ({ name: p.name, description: p.description, route: p.route, terms: `${p.name} ${p.description} ${p.terms}` })), { name: chat.name, description: chat.description, route: chat.route, terms: 'chat message people direct group conversation human' }, { name: 'Liv Teams', description: 'The collaboration system behind project spaces, team chat, tasks, and shared progress.', route: '/features/liv-teams', terms: 'liv teams collaboration teamwork project workspace' }];
function Brand() { return <span className="golearn-brand"><img src="/golearn-wordmark.png" alt="GoLearn" width="148" height="58" /></span>; }
export default function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const term = search.trim().toLowerCase();
  const results = useMemo(() => term ? links.filter(item => item.terms.toLowerCase().includes(term)).slice(0, 5) : [], [term]);
  const go = (route: string) => {
    setMenuOpen(false); setSearchOpen(false);
    const protectedRoute = route.startsWith('/features') || route === '/mentory' || route === '/chat';
    navigate(!isAuthenticated && protectedRoute ? '/login' : route, !isAuthenticated && protectedRoute ? { state: { from: route } } : undefined);
  };
  return <div className="golearn-home">
    <header className="golearn-nav-wrap"><nav className="golearn-nav" aria-label="Main navigation">
      <button className="brand-button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="GoLearn home"><Brand /></button>
      <div className={`golearn-nav-links${menuOpen ? ' is-open' : ''}`}><a href="#discover" onClick={() => setMenuOpen(false)}>Discover</a><a href="#how-it-connects" onClick={() => setMenuOpen(false)}>How it connects</a><a href="#human-chat" onClick={() => setMenuOpen(false)}>Chat</a>
        <button className="theme-toggle" onClick={toggleTheme} aria-pressed={theme === 'dark'} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="nav-login" onClick={() => navigate('/login')}>Log in</button><button className="nav-signup" onClick={() => navigate('/register')}>Create account <ArrowRight size={16} /></button></div>
      <button className="nav-menu-toggle" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X /> : <Menu />}</button>
    </nav></header>
    <main>
      <section className="golearn-hero" aria-labelledby="hero-title"><div className="hero-copy"><span className="hero-eyebrow">Learning moves further together</span><h1 id="hero-title">Learn together.<br /><em>Go further.</em></h1><p className="hero-lede">Find guidance, grow your skills, build ideas into projects, and connect with people who help you take the next step.</p><div className="hero-actions"><button className="button-primary" onClick={() => navigate('/register')}>Get started <ArrowRight size={17} /></button><a className="quiet-link" href="#discover">explore GoLearn <ArrowDownRight size={17} /></a></div><div className="hero-note"><span className="note-mark">G</span><span><strong>One GoLearn account</strong><small>Learn. Make. Grow.</small></span></div></div>
        <div className="hero-art" aria-label="A learning community sharing knowledge"><img className="hero-photo" src="/images/golearn-mentory.webp" alt="Learners working together around a laptop" fetchPriority="high" /><span className="photo-stamp"><Sparkles size={15} /> LEARN · MAKE · GROW</span><div className="hero-float-card"><span className="float-icon"><MessageCircle size={18} /></span><span><strong>Better together</strong><small>Make progress with people</small></span></div><div className="hero-orbit hero-orbit-one" /><div className="hero-orbit hero-orbit-two" /></div>
      </section>
      <section className="discover-section" id="discover" aria-labelledby="discover-title"><div className="section-title-row"><div><span className="section-overline">explore GoLearn</span><h2 id="discover-title">Find a path.<br /><em>Make it yours.</em></h2></div><p>Four ways to move forward, built around one connected identity.</p></div>
        <div className="discovery-search-wrap"><label className="discovery-search" htmlFor="discover-search"><Search size={19} /><input id="discover-search" type="search" value={search} onChange={e => { setSearch(e.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onKeyDown={e => { if (e.key === 'Escape') setSearchOpen(false); if (e.key === 'Enter' && results[0]) { e.preventDefault(); go(results[0].route); } }} placeholder="Search Mentory, projects, chat…" autoComplete="off" /><span>SEARCH</span></label>
          {searchOpen && term && <div className="search-results" role="region" aria-label="GoLearn search results">{results.length ? results.map(item => <button key={item.name} onClick={() => go(item.route)}><span><strong>{item.name}</strong><small>{item.description}</small></span><ArrowRight size={16} /></button>) : <p>No matches yet. Try “mentor”, “Hanna”, “projects”, or “chat”.</p>}</div>}</div>
        {searchOpen && <button className="search-dismiss" onClick={() => setSearchOpen(false)}>Close results</button>}
        <div className="pillar-masonry">{pillars.map((p, index) => { const Icon = p.icon; return <button key={p.name} className={`pillar-card pillar-${p.tone} pillar-card-${index + 1}`} onClick={() => go(p.route)} aria-label={`Explore ${p.name}: ${p.description}`}><img src={p.image} alt={p.imageAlt} loading="lazy" decoding="async" /><span className="pillar-wash" /><span className="pillar-topline"><span className="pillar-icon">{p.name === 'Hanna' ? <MessageCircle size={19} /> : <Icon size={19} />}</span><span className="pillar-number">0{index + 1} / 04</span></span><span className="pillar-copy"><small>{p.eyebrow}</small><strong>{p.name}</strong><span>{p.description}</span><i>Explore <ArrowRight size={16} /></i></span></button>; })}</div>
      </section>
      <section className="connection-section" id="how-it-connects" aria-labelledby="connection-title"><div className="connection-heading"><span className="section-overline">One connected ecosystem</span><h2 id="connection-title">Ideas move further<br /><em>when everything connects.</em></h2><p>Start with guidance, find your people, make a project, and discover support to take it further.</p></div>
        <div className="connection-flow" aria-label="How GoLearn services connect"><div className="flow-step"><span>01</span><HeartHandshake size={22} /><strong>Mentory</strong><small>People & guidance</small></div><i aria-hidden="true">→</i><div className="flow-step"><span>02</span><BriefcaseBusiness size={22} /><strong>Projects</strong><small>Ideas into action</small></div><i aria-hidden="true">→</i><div className="flow-step flow-support"><span>03</span><Users size={22} /><strong>Liv Teams</strong><small>Collaboration for projects</small></div><i aria-hidden="true">→</i><div className="flow-step"><span>04</span><Sparkles size={22} /><strong>Liv Fund</strong><small>Support for impact</small></div></div>
        <div className="connection-foot"><span><MessageCircle size={16} /> Human Chat keeps people connected across the journey.</span><span><Sparkles size={16} /> Hanna is your separate AI partner when you need a thinking companion.</span></div>
      </section>
      <section className="human-chat-section" id="human-chat" aria-labelledby="chat-title"><div className="human-chat-art"><img src={chat.image} alt={chat.imageAlt} loading="lazy" decoding="async" /><span className="chat-art-badge"><MessageCircle size={18} /> Real people. Real conversations.</span></div><div className="human-chat-copy"><span className="section-overline">Human-to-human communication</span><h2 id="chat-title">Some things are<br /><em>better talked through.</em></h2><p>{chat.description} Conversations sync with your GoLearn account and stay distinct from Hanna AI.</p><button className="button-primary" onClick={() => go(chat.route)}>Open Chat System <ArrowRight size={17} /></button><small>One-to-one and group conversations · private to their participants</small></div></section>
      <section className="closing-cta"><div><span className="section-overline">Your next step starts here</span><h2>Find your people.<br /><em>Make something matter.</em></h2></div><button className="button-light" onClick={() => navigate('/register')}>Create your GoLearn account <ArrowRight size={17} /></button></section>
    </main>
    <footer className="golearn-footer"><button className="brand-button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Brand /></button><span>Learn together. Go further.</span><div><a href="#discover">Discover</a><button onClick={() => navigate('/about')}>About</button><a href="/terms">Terms of Service</a><a href="/privacy-policy">Privacy Policy</a><button onClick={() => navigate('/login')}>Log in</button></div><small>© 2026 GoLearn</small></footer>
  </div>;
}
