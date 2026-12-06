"""Cloudflare R2 上传（S3 兼容）。"""

from __future__ import annotations

import boto3
from botocore.config import Config

from worker.config import settings

_client = None


def _get_client():
    global _client
    if _client is None:
        _client = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )
    return _client


def upload_image(data: bytes, key: str) -> str:
    _get_client().put_object(
        Bucket=settings.r2_bucket,
        Key=key,
        Body=data,
        ContentType="image/jpeg",
    )
    return f"{settings.r2_public_base_url.rstrip('/')}/{key}"
