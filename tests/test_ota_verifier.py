from __future__ import annotations

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "installer"))

from ota_verifier import (
    OtaPackageManifest,
    backup_and_apply_with_rollback,
    compute_sha256,
    verify_ota_package,
)


def test_ota_package_verifies_checksum_arch_and_signature(tmp_path: Path) -> None:
    pkg = tmp_path / "hugo-box-0.2.0.tar.gz"
    pkg.write_bytes(b"hugo-ota-payload-v0.2.0")
    digest = compute_sha256(pkg)

    manifest = OtaPackageManifest(
        version="0.2.0",
        channel="canary",
        target_arch="aarch64",
        sha256=digest,
        signature_hex="deadbeef",
        min_compatible_version="0.1.0",
    )

    ok, reason = verify_ota_package(
        pkg, manifest, current_arch="aarch64", verify_signature_fn=lambda _m, _s: True
    )
    assert ok is True
    assert reason == "verified"

    bad_arch, r_arch = verify_ota_package(
        pkg, manifest, current_arch="x86_64", verify_signature_fn=lambda _m, _s: True
    )
    assert bad_arch is False
    assert r_arch.startswith("arch_mismatch")

    bad_sig, r_sig = verify_ota_package(
        pkg, manifest, current_arch="aarch64", verify_signature_fn=lambda _m, _s: False
    )
    assert bad_sig is False
    assert r_sig == "invalid_signature"


def test_ota_rolls_back_automatically_when_health_check_fails(tmp_path: Path) -> None:
    live = tmp_path / "live"
    staged = tmp_path / "staged"
    backup = tmp_path / "backup"
    live.mkdir()
    staged.mkdir()
    (live / "version.txt").write_text("0.1.0", encoding="utf-8")
    (staged / "version.txt").write_text("0.2.0-broken", encoding="utf-8")

    ok, status = backup_and_apply_with_rollback(
        live_dir=live,
        staged_dir=staged,
        backup_dir=backup,
        health_check_fn=lambda: False,
    )
    assert ok is False
    assert status == "rolled_back_after_health_failure"
    assert (live / "version.txt").read_text(encoding="utf-8") == "0.1.0"
