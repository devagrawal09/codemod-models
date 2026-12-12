function Card({ title }) { return <article>{title}{Object.keys(arguments[0])}</article>; }
Card.defaultProps = { title: "Hi" };
