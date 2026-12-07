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
