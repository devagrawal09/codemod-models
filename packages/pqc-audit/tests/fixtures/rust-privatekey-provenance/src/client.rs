use std::sync::Arc;
use crate::{fake, load_local_keys, load_remote_keys, local_key, PrivateKey};

pub async fn loop_export() -> Result<(), ()> {
    let keys = load_remote_keys().await?;
    for key in keys {
        let key = Arc::new(key);
        key.public_key().to_openssh().map_err(|_| ())?;
    }
    Ok(())
}

pub async fn next_export() -> Result<(), ()> {
    let key = load_remote_keys().await?.into_iter().next().ok_or_else(|| ())?;
    key.public_key().to_openssh().map_err(|_| ())?;
    Ok(())
}

pub async fn local_loop() -> Result<(), ()> {
    let keys = load_local_keys().await?;
    for key in keys {
        let key = Arc::new(key);
        key.public_key().to_openssh()?;
    }
    Ok(())
}

pub async fn local_next() -> Result<(), ()> {
    let key = load_local_keys().await?.into_iter().next().ok_or_else(|| ())?;
    key.public_key().to_openssh()?;
    Ok(())
}

pub async fn shadowed() -> Result<(), ()> {
    let keys = load_remote_keys().await?;
    for key in keys {
        let key = local_key();
        key.public_key().to_openssh()?;
    }
    let key = fake::load_remote_keys().await?.into_iter().next().ok_or_else(|| ())?;
    key.public_key().to_openssh()?;
    Ok(())
}

pub async fn fake_arc() -> Result<(), ()> {
    struct Arc;
    impl Arc {
        fn new<T>(_: T) -> PrivateKey { local_key() }
    }
    for key in load_remote_keys().await? {
        let key = Arc::new(key);
        key.public_key().to_openssh()?;
    }
    Ok(())
}
