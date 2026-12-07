mod helpers;
use helpers::issue as make;

pub fn outer() {
    make();
    helpers::Helper
        .verify(todo!());
    helpers::Helper.sign();
    helpers::deferred();
    lookalike::issue();
}

pub fn second_hop() { outer(); }

mod lookalike {
    pub fn issue() {}
}

pub fn config_only() {
    helpers::read_algorithm();
    helpers::build_message();
    helpers::build_client();
    helpers::read_key();
    helpers::build_tls();
}
