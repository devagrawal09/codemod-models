class Card extends React.Component {
  render() { return <div>{this.props.title}</div>; }
}
Card.defaultProps = { title: "hi" };
