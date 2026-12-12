const First = ({ text }) => <p>{text}</p>;
First.defaultProps = { text: "example", ...otherDefaults };
const Second = ({ text }) => <p>{text}</p>;
Second.defaultProps = { text: "example", missing: "not destructured" };
