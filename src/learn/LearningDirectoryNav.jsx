import { useEffect, useRef, useState } from "react";
import { DirectorySidebar } from "../platform/DirectoryWorkspace.jsx";
import LearningDirectionMenu, { DirectoryChevron as Chevron } from "./LearningDirectionMenu.jsx";
import { ETF_CATALOG_ID } from "./learning-content.js";
import CourseIcon from "./CourseIcon.jsx";
import "./learning-directory-nav.css";

function useReadingSection(items, sidebarRef) {
  const [activeId, setActiveId] = useState(items[0].id);
  useEffect(() => {
    const sections = items.map(item => document.getElementById(item.id)).filter(Boolean);
    if (!sections.length) return;
    let frame = 0;
    function update() {
      frame = 0;
      // Match the anchor's offset, including the compact sticky menu on mobile.
      const offset = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 24;
      let current = sections[0].id;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= offset) current = section.id;
        else break;
      }
      setActiveId(previous => previous === current ? previous : current);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    const observer = new ResizeObserver(schedule);
    sections.forEach(section => observer.observe(section));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      observer.disconnect();
    };
  }, [items]);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    const current = sidebar?.querySelector('[aria-current="location"]');
    if (!current || !current.getClientRects().length || window.matchMedia("(max-width: 1050px)").matches) return;
    const bounds = sidebar.getBoundingClientRect();
    const link = current.getBoundingClientRect();
    // Scroll only the directory itself in short windows, never the reading page.
    if (link.top < bounds.top + 8) sidebar.scrollTop += link.top - bounds.top - 8;
    else if (link.bottom > bounds.bottom - 8) sidebar.scrollTop += link.bottom - bounds.bottom + 8;
  }, [activeId, sidebarRef]);
  return activeId;
}

export default function LearningDirectoryNav({ page }) {
  const sidebarRef = useRef(null);
  const mobileToggleRef = useRef(null);
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [items] = useState(() => {
    const { exam, followUp, theme } = page.course;
    const sections = page.stages.map((stage, index) => ({ id: stage.id, label: stage.shortTitle, number: String(index + 1).padStart(2, "0") }));
    if (exam) {
      const examAfter = sections.findIndex(section => section.id === exam.afterStageId);
      sections.splice(examAfter === -1 ? sections.length : examAfter + 1, 0, { id: exam.id, label: exam.shortTitle, icon: "review" });
    }
    sections.push({ id: followUp.id, label: "进阶与实操", icon: "practice" });
    if (theme === "etf") sections.push({ id: ETF_CATALOG_ID, label: "ETF 主题目录", icon: "stock" });
    return sections;
  });
  const activeId = useReadingSection(items, sidebarRef);
  const activeItem = items.find(item => item.id === activeId) || items[0];
  const listId = `${page.course.theme}-chapter-directory`;

  useEffect(() => {
    if (!mobileOpen) return;
    function closeOutside(event) {
      if (!sidebarRef.current?.contains(event.target)) setMobileOpen(false);
    }
    function closeEscape(event) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileToggleRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [mobileOpen]);

  return <DirectorySidebar ref={sidebarRef} className={`sl-topic-directory${expanded ? " is-expanded" : ""}${mobileOpen ? " is-mobile-open" : ""}`} aria-label="学习目录">
    <b className="sl-directory-title">学习中心</b>
    <LearningDirectionMenu path={page.path} expanded={expanded} listId={listId}
      onToggle={()=>{if(window.matchMedia('(max-width: 1050px)').matches)setMobileOpen(value=>!value);else setExpanded(value=>!value);}}
      onDisclosure={()=>setExpanded(value=>!value)}>
          <ol className="sl-chapter-directory" id={listId} aria-label={`${page.directoryLabel}章节`}>
            {items.map(item => <li key={item.id} className={item.icon ? "sl-directory-extra" : undefined}>
              <a href={`#${item.id}`} aria-current={item.id === activeId ? "location" : undefined} onClick={() => setMobileOpen(false)}>
                {item.number ? <span className="sl-directory-number" aria-hidden="true">{item.number}</span> : <CourseIcon name={item.icon} />}
                <span>{item.label}</span>
              </a>
            </li>)}
          </ol>
    </LearningDirectionMenu>
    <button ref={mobileToggleRef} className="sl-mobile-directory-toggle" type="button" aria-expanded={mobileOpen} aria-controls={listId}
      onClick={() => setMobileOpen(value => !value)}>
      <span>章节目录</span><strong>{activeItem.number} {activeItem.label}</strong><Chevron />
    </button>
  </DirectorySidebar>;
}
