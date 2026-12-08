// tone: green | amber | orange | red | blue
export default function Badge({ tone='green', icon:Icon, children }) {
  return <span className={`badge badge-${tone}`}>{Icon && <Icon size={14} strokeWidth={1.75}/>}{children}</span>
}
