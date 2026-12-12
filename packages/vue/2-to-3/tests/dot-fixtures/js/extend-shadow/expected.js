// TODO(vue2-to-3): Replace imported Vue.extend with defineComponent only after checking instance/construction usage and other Vue APIs.
import Vue from 'vue'
function other(Vue) { return Vue.extend({}) }
export default Vue.extend({})
