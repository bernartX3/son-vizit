#!/usr/bin/env bash
# Yontar, boyar ve dört açıdan önizleme çıkarır.
cd "$(dirname "$0")" || exit 1
node yont.mjs "$@" && python kavram.py yaz || exit 1
node bak.mjs --out beden & node bak.mjs --yuz --out yuz &
node bak.mjs --aci 145 --out arka & node bak.mjs --yuz --aci 55 --out profil &
wait
