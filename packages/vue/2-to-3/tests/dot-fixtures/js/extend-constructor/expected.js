// TODO(vue2-to-3): Replace imported Vue.extend with defineComponent only after checking instance/construction usage and other Vue APIs.
import Vue from 'vue'
const Ctor = Vue.extend({})
new Ctor()
