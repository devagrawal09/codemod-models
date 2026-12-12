export const Badge = ({ visible, caption }: Props) => visible ? <span>{caption}</span> : null;
Badge.defaultProps = { visible: true, caption: null };
