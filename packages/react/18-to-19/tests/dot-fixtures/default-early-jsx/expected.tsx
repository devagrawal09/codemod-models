function Card({ title }) { return <article>{title}</article>; }
const first = <Card />;
Card.defaultProps = { title: "Late" };
