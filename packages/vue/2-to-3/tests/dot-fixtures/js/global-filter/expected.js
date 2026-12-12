// TODO(vue2-to-3): Replace legacy filter registration and pipe expressions with methods or computed values after checking scope.
import Vue from 'vue'
Vue.filter('upper', s => s.toUpperCase())
