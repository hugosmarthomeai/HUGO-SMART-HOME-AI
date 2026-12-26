from __future__ import annotations

import hashlib
import shutil
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class OtaPackageManifest:
    version: str
    channel: str  # canary | staging | stable
    target_arch: str
    sha256: str
    signature_hex: str
    min_compatible_version: str


def compute_sha256(file_path: Path) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_ota_package(
    package_path: Path,
    manifest: OtaPackageManifest,
    *,
    current_arch: str,
    verify_signature_fn,
) -> tuple[bool, str]:
    """Verify architecture compatibility, SHA-256 checksum, and Ed25519 signature before applying OTA."""
    if manifest.target_arch != current_arch:
        return False, f"arch_mismatch:{current_arch}!={manifest.target_arch}"
    if not package_path.exists():
        return False, "package_missing"

    actual_sha = compute_sha256(package_path)
    if actual_sha.lower() != manifest.sha256.lower():
        return False, "checksum_mismatch"

    if not verify_signature_fn(actual_sha.encode("utf-8"), bytes.fromhex(manifest.signature_hex)):
        return False, "invalid_signature"

    return True, "verified"


def backup_and_apply_with_rollback(
    *,
    live_dir: Path,
    staged_dir: Path,
    backup_dir: Path,
    health_check_fn,
) -> tuple[bool, str]:
    """Backup live directory, swap in staged update, run health check, and rollback automatically on failure."""
    if backup_dir.exists():
        shutil.rmtree(backup_dir)
    if live_dir.exists():
        shutil.copytree(live_dir, backup_dir)
        shutil.rmtree(live_dir)

    shutil.copytree(staged_dir, live_dir)
    if health_check_fn():
        return True, "updated_and_verified"

    # Rollback on failed post-update health check
    if live_dir.exists():
        shutil.rmtree(live_dir)
    if backup_dir.exists():
        shutil.copytree(backup_dir, live_dir)
    return False, "rolled_back_after_health_failure"
