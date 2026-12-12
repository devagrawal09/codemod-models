function First(props) { return <Widget {...props} />; }
First.defaultProps = { title: "A" };
const Second = ({ title, ...rest }) => <Widget title={title} {...rest} />;
Second.defaultProps = { title: "B" };
