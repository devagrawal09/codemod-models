function First({ text = "already here" }) { return <p>{text}</p>; }
First.defaultProps = { text: "old" };
const Second = ({ text }) => <p>{text}</p>;
Second.defaultProps = { text: "second" };
const data = Second.defaultProps;
