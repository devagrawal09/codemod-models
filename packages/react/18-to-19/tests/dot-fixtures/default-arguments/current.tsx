function Card({ title = "Hi" }) { return <article>{title}{Object.keys(arguments[0])}</article>; }
