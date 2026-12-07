function run(key, data) {
  return key.sign(data);
}

function hide(x, data) {
  return x.encrypt(data);
}
