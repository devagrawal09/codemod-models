import { mount } from 'enzyme'
describe('group', () => {
  const shared = mount(<Button />)
  it('keeps suite-scope mount for review', () => {
    expect(shared.find('button').text()).toBe('Click')
  })
  it('uses no semicolons', () => {
    const wrapper = mount(<button onClick={handle}>Click</button>)
    wrapper.find('button').simulate('click')
    wrapper.find('button').text()
  })
})
