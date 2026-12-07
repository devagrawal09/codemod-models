use transport::trust_policy as policy;


pub async fn boot() {
    let _ = Some(policy(()).await);
    unrelated::trust_policy(());
}

pub fn top() {
    boot();
}

mod unrelated {
    pub fn trust_policy(_: ()) {}
}
