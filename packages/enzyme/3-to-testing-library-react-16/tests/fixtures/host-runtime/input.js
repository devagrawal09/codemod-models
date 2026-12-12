const React = require('react');
const assert = require('node:assert/strict');
const { mount, shallow } = require('enzyme');

it('runs a host click and change with the same handler input', () => {
  const received = [];
  const wrapper = mount(<form>
    <input id="field" onChange={event => received.push(event.target.value)} />
    <button type="button" onClick={() => received.push('click')}>Go</button>
  </form>);
  assert.equal(wrapper.find('button').text(), 'Go');
  wrapper.find('#field').simulate('change', { target: { value: 'new' } });
  wrapper.find('button').simulate('click');
  assert.deepEqual(received, ['new', 'click']);
});

it('reads a shallow intrinsic tree', () => {
  const wrapper = shallow(<div><span>Hello</span><span>World</span></div>);
  assert.equal(wrapper.find('span').length, 2);
  assert.equal(wrapper.find('span').exists(), true);
  assert.equal(wrapper.text(), 'HelloWorld');
});
