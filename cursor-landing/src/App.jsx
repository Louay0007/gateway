import BannerSection from "./sections/banner/App.jsx"
import "./sections/banner/style.css"
import SiteNavigation from "./sections/site-navigation/App.jsx"
import "./sections/site-navigation/style.css"
import CodingAgentHero from "./sections/coding-agent-hero/App.jsx"
import "./sections/coding-agent-hero/style.css"
import TrustedTeams from "./sections/trusted-teams/App.jsx"
import "./sections/trusted-teams/style.css"
import Uptime from "./sections/uptime/App.jsx"
import "./sections/uptime/style.css"
import AgentsTurnIdeasIntoCode from "./sections/agents-turn-ideas-into-code/App.jsx"
import "./sections/agents-turn-ideas-into-code/style.css"
import AutonomousParallelAgents from "./sections/autonomous-parallel-agents/App.jsx"
import "./sections/autonomous-parallel-agents/style.css"
import AgentsAcrossTools from "./sections/agents-across-tools/App.jsx"
import "./sections/agents-across-tools/style.css"
import AiTeammates from "./sections/ai-teammates/App.jsx"
import "./sections/ai-teammates/style.css"
import MobileApp from "./sections/mobile-app/App.jsx"
import "./sections/mobile-app/style.css"
import CustomerTestimonials from "./sections/customer-testimonials/App.jsx"
import "./sections/customer-testimonials/style.css"
import StayOnTheFrontier from "./sections/stay-on-the-frontier/App.jsx"
import "./sections/stay-on-the-frontier/style.css"
import Changelog from "./sections/changelog/App.jsx"
import "./sections/changelog/style.css"
import ResearchTeamAndCareers from "./sections/research-team-and-careers/App.jsx"
import "./sections/research-team-and-careers/style.css"
import ZainoTeam from "./sections/zaino-team/App.jsx"
import "./sections/zaino-team/style.css"
import Pricing from "./sections/pricing/App.jsx"
import "./sections/pricing/style.css"
import Faq from "./sections/faq/App.jsx"
import "./sections/faq/style.css"
import RecentHighlights from "./sections/recent-highlights/App.jsx"
import "./sections/recent-highlights/style.css"
import DownloadCallToAction from "./sections/download-call-to-action/App.jsx"
import "./sections/download-call-to-action/style.css"
import SiteFooter from "./sections/site-footer/App.jsx"
import "./sections/site-footer/style.css"
import "./wrappers.css"

export default () => (
  <>
    <div className="banner-root"><BannerSection /></div>
    <div className="site-navigation-root"><SiteNavigation /></div>
    <div className="coding-agent-hero-root"><CodingAgentHero /></div>
    <div className="trusted-teams-root"><TrustedTeams /></div>
    <div className="uptime-root"><Uptime /></div>
    <div className="agents-turn-ideas-into-code-root"><AgentsTurnIdeasIntoCode /></div>
    <div className="autonomous-parallel-agents-root"><AutonomousParallelAgents /></div>
    <div className="agents-across-tools-root"><AgentsAcrossTools /></div>
    <div className="ai-teammates-root"><AiTeammates /></div>
    <div className="mobile-app-root"><MobileApp /></div>
    <div className="customer-testimonials-root"><CustomerTestimonials /></div>
    <div className="stay-on-the-frontier-root"><StayOnTheFrontier /></div>
    <div className="changelog-root"><Changelog /></div>
    <div className="research-team-and-careers-root"><ResearchTeamAndCareers /></div>
    <div className="zaino-team-root"><ZainoTeam /></div>
    <div className="pricing-root"><Pricing /></div>
    <div className="faq-root"><Faq /></div>
    <div className="recent-highlights-root"><RecentHighlights /></div>
    <div className="download-call-to-action-root"><DownloadCallToAction /></div>
    <div className="site-footer-root"><SiteFooter /></div>
  </>
)
