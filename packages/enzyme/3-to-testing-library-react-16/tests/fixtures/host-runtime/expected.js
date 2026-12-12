const React = require('react');
const assert = require('node:assert/strict');
const { render: rtlRender, fireEvent: rtlFireEvent } = require("@testing-library/react");

it('runs a host click and change with the same handler input', () => {
  const received = [];
  const wrapper = rtlRender(<form>
    <input id="field" onChange={event => received.push(event.target.value)} />
    <button type="button" onClick={() => received.push('click')}>Go</button>
  </form>);
  assert.equal(((matches = wrapper.container.querySelectorAll("button")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "button"); return (element.textContent ?? ""); })(), 'Go');
  void ((matches = wrapper.container.querySelectorAll("#field")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "#field"); return rtlFireEvent.change(element, { target: { value: 'new' } }); })();
  void ((matches = wrapper.container.querySelectorAll("button")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "button"); return rtlFireEvent.click(element); })();
  assert.deepEqual(received, ['new', 'click']);
});

it('reads a shallow intrinsic tree', () => {
  const wrapper = rtlRender(<div><span>Hello</span><span>World</span></div>);
  assert.equal(wrapper.container.querySelectorAll("span").length, 2);
  assert.equal((wrapper.container.querySelector("span") !== null), true);
  assert.equal((wrapper.container.textContent ?? ""), 'HelloWorld');
});
