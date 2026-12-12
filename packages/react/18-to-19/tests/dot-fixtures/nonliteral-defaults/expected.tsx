const Greeting = ({ text }) => <span>{text}</span>;
Greeting.defaultProps = { text: getGreeting() };
