import './directory-workspace.css';

export function DirectoryWorkspace({ children, className = '' }) {
  return <div className={`wt-directory-workspace ${className}`}>{children}</div>;
}

export function DirectorySidebar({ children, className = '', ...props }) {
  return <aside className={`wt-directory-sidebar ${className}`} {...props}>{children}</aside>;
}
