import { useReadingEvents } from './useReadingEvents.js';

export default function QuotaNoticeLink({href, children, ...attrs}) {
  const trackRead=useReadingEvents();
  const notice=event=>trackRead(event,'qdii_notice');
  return <a {...attrs} href={href} target="_blank" rel="noopener noreferrer"
    onClick={notice} onAuxClick={notice}>{children}</a>;
}
