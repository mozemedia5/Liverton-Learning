# GoLearn onboarding, discovery, and reliability plan

## Implementation approach

Use the supplied `mozemedia5/Liverton-learning` repository as the source of truth. Preserve the existing Vite + React + TypeScript + React Router architecture, Firebase Auth/Firestore data model, route names, shared application identity, and separate `platform_admin` authorization path. Replace the public `/get-started` role-picker experience with a compatibility redirect to `/register` (defaulting to the existing safe learner role while preserving intended destinations); retain explicit role-specific registration URLs already used by guides. Replace indefinite, full-screen initialization/load branding with accessible lightweight skeletons for lazy routes and targeted account-state placeholders only where authentication truly blocks routing. Do not replace Firebase chat or Mentory with mock functionality.

Refresh the public discovery page in the existing landing components and styles: mobile-first editorial typography, image-first masonry, search and section navigation, four equally prominent pillars (Mentory, Hanna, Projects, Liv Fund), Liv Teams identified as collaboration for Projects, a distinct human-to-human Chat discovery section linked to `/chat`/`/chat/:chatId`, clear service relationships, theme support, and direct CTAs to account creation. Connect each control to an existing route/anchor; preserve useful About and login access. Review and correct only verified chat/Mentory defects, maintaining existing persistent Firestore conversations, subscriptions, identities, participant authorization, one-to-one/group chat, and Hanna separation. Respect the existing single `UserRole` field and never allow public signup to claim `platform_admin`.

## Project structure

- `src/App.tsx`: React Router, public compatibility routes, lazy-load fallback, protected user/admin routes.
- `src/pages/LandingPage.tsx` and `src/pages/landing.css`: public discovery layout, responsive styling, theme, search/navigation/CTAs.
- `src/pages/RoleSelection.tsx` or a route redirect: legacy onboarding URL compatibility; no user-facing role-selection step.
- `src/pages/register/Register.tsx`: existing Firebase account creation and preserved deep-link behavior.
- `src/components/LoadingSkeleton.tsx` and `src/components/LogoLoader.tsx`: compact skeleton/loading surfaces, not a blocking initialization screen.
- `src/pages/features/Chat.tsx`, `src/services/chatService.ts`, `firestore.rules`, and chat tests: human chat audit and focused corrections only.
- `src/pages/features/Mentory.tsx`, `src/services/mentoryService.ts`, and Mentory tests: verify existing functional discovery/requests/workspaces and connected chat.
- `public/manus-routes.json`: synchronized route inventory if route patterns change.

## Design direction

- **Movement:** Pinterest × Ideogram-inspired editorial discovery, adapted to GoLearn rather than copying either product.
- **Core principles:** image-led browsing; equal visual weight for the four pillars; clear connection map from discovery to collaboration; accessible, fast, and gender-neutral interaction.
- **Color philosophy:** warm paper and charcoal create editorial calm; restrained GoLearn violet and mint accents distinguish AI, human collaboration, and opportunity without gender-coded cues.
- **Layout paradigm:** staggered masonry and image-led cards above compact supporting explanation, with one coherent full-width relationship strip rather than repeated equal grids.
- **Signature elements:** gently rounded image panels with readable overlays; compact taxonomy labels; an explicit flow connecting Projects ↔ Liv Teams ↔ Chat.
- **Interaction philosophy:** accessible buttons, keyboard-usable search/navigation, direct destinations, no dead-end cards, theme-aware states.
- **Animation:** short, subtle reveal/hover movement only; disable motion when reduced-motion is requested and never delay interaction.
- **Typography:** retain/reuse existing DM Sans body and Space Grotesk display stack, with fluid editorial heading scale and concise labels.
- **Brand essence:** GoLearn helps people learn, build, find human guidance, and fund impact in one connected place; thoughtful, capable, welcoming.
- **Brand voice:** direct and inviting (“Find your next idea.” / “Learn with people, then make something real.”).
- **Wordmark & logo:** reuse the repository’s existing GoLearn mark; no substitute identity asset.
- **Signature brand color:** GoLearn violet, used sparingly as the interaction accent.

## Required outcomes

1. Remove the “Who are you?” page from normal onboarding and make every Get Started action open account creation directly; preserve legacy route compatibility and any meaningful return/deep-link destination.
2. Remove the black full-page “INITIALIZING…” wait as the routine route/lazy-load experience. Use compact, accessible skeleton/loading states; optimize the first route using existing lazy-loading and PWA mechanisms without introducing a false promise that an online Firebase-backed app can never perform network requests.
3. Redesign the responsive GoLearn landing page around image-first discovery and give Mentory, Hanna, Projects, and Liv Fund equal prominence; explain Liv Teams as the collaboration system supporting Projects.
4. Present human-to-human Chat as a core, discoverable service, linking to the real chat interface. Preserve distinct Hanna AI conversations.
5. Audit the actual Firebase human chat and Mentory paths. Preserve existing persistent one-to-one/group conversations, real-time listeners, sender/participant identities, authorization, existing routes, and Mentory-to-human-chat integration; correct only concrete defects found.
6. Keep user and platform administrator roles non-overlapping: maintain the current role normalization, public registration permissions, protected admin routes, and Firebase security boundaries.
7. Keep search, CTAs, navigation, theme, authentication, responsive states, and accessibility controls functional.
8. Run available type checking, linting, tests, and production build; report exact verification outcomes and any infrastructure-dependent limits.
