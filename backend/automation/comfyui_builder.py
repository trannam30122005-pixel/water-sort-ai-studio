from __future__ import annotations

from typing import Any


def build_comfyui_api_prompt(
    sdxl_prompt: str,
    negative_prompt: str = "blurry, text, watermark, low contrast, cluttered background",
    include_rmbg: bool = False,
    seed: int = 42,
    checkpoint: str = "sd_xl_base_1.0.safetensors",
) -> dict[str, Any]:
    graph: dict[str, Any] = {
        "1": {
            "class_type": "CheckpointLoaderSimple",
            "inputs": {"ckpt_name": checkpoint},
        },
        "2": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": sdxl_prompt, "clip": ["1", 1]},
        },
        "3": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": negative_prompt, "clip": ["1", 1]},
        },
        "4": {
            "class_type": "EmptyLatentImage",
            "inputs": {"width": 1024, "height": 1024, "batch_size": 1},
        },
        "5": {
            "class_type": "KSampler",
            "inputs": {
                "seed": int(seed),
                "steps": 28,
                "cfg": 7.0,
                "sampler_name": "dpmpp_2m",
                "scheduler": "karras",
                "denoise": 1.0,
                "model": ["1", 0],
                "positive": ["2", 0],
                "negative": ["3", 0],
                "latent_image": ["4", 0],
            },
        },
        "6": {
            "class_type": "VAEDecode",
            "inputs": {"samples": ["5", 0], "vae": ["1", 2]},
        },
    }

    if include_rmbg:
        graph["7"] = {
            "class_type": "ImageRemoveBackground+",
            "inputs": {"image": ["6", 0]},
        }
        graph["8"] = {
            "class_type": "SaveImage",
            "inputs": {"filename_prefix": "watersort_asset_cutout", "images": ["7", 0]},
        }
    else:
        graph["7"] = {
            "class_type": "SaveImage",
            "inputs": {"filename_prefix": "watersort_asset", "images": ["6", 0]},
        }

    return graph


def build_comfyui_ui_workflow(
    sdxl_prompt: str,
    negative_prompt: str = "blurry, text, watermark, low contrast, cluttered background",
    include_rmbg: bool = False,
    seed: int = 42,
    checkpoint: str = "sd_xl_base_1.0.safetensors",
) -> dict[str, Any]:
    nodes: list[dict[str, Any]] = [
        {
            "id": 1,
            "type": "CheckpointLoaderSimple",
            "pos": [40, 120],
            "size": [320, 98],
            "outputs": [
                {"name": "MODEL", "type": "MODEL", "links": [1]},
                {"name": "CLIP", "type": "CLIP", "links": [2, 3]},
                {"name": "VAE", "type": "VAE", "links": [7]},
            ],
            "widgets_values": [checkpoint],
        },
        {
            "id": 2,
            "type": "CLIPTextEncode",
            "pos": [420, 40],
            "size": [380, 160],
            "inputs": [{"name": "clip", "type": "CLIP", "link": 2}],
            "outputs": [{"name": "CONDITIONING", "type": "CONDITIONING", "links": [4]}],
            "widgets_values": [sdxl_prompt],
        },
        {
            "id": 3,
            "type": "CLIPTextEncode",
            "pos": [420, 240],
            "size": [380, 120],
            "inputs": [{"name": "clip", "type": "CLIP", "link": 3}],
            "outputs": [{"name": "CONDITIONING", "type": "CONDITIONING", "links": [5]}],
            "widgets_values": [negative_prompt],
        },
        {
            "id": 4,
            "type": "EmptyLatentImage",
            "pos": [420, 400],
            "size": [280, 106],
            "outputs": [{"name": "LATENT", "type": "LATENT", "links": [6]}],
            "widgets_values": [1024, 1024, 1],
        },
        {
            "id": 5,
            "type": "KSampler",
            "pos": [860, 120],
            "size": [315, 262],
            "inputs": [
                {"name": "model", "type": "MODEL", "link": 1},
                {"name": "positive", "type": "CONDITIONING", "link": 4},
                {"name": "negative", "type": "CONDITIONING", "link": 5},
                {"name": "latent_image", "type": "LATENT", "link": 6},
            ],
            "outputs": [{"name": "LATENT", "type": "LATENT", "links": [8]}],
            "widgets_values": [int(seed), "fixed", 28, 7.0, "dpmpp_2m", "karras", 1.0],
        },
        {
            "id": 6,
            "type": "VAEDecode",
            "pos": [1220, 140],
            "size": [210, 46],
            "inputs": [
                {"name": "samples", "type": "LATENT", "link": 8},
                {"name": "vae", "type": "VAE", "link": 7},
            ],
            "outputs": [{"name": "IMAGE", "type": "IMAGE", "links": [9]}],
        },
    ]

    links: list[list[Any]] = [
        [1, 1, 0, 5, 0, "MODEL"],
        [2, 1, 1, 2, 0, "CLIP"],
        [3, 1, 1, 3, 0, "CLIP"],
        [4, 2, 0, 5, 1, "CONDITIONING"],
        [5, 3, 0, 5, 2, "CONDITIONING"],
        [6, 4, 0, 5, 3, "LATENT"],
        [7, 1, 2, 6, 1, "VAE"],
        [8, 5, 0, 6, 0, "LATENT"],
    ]

    if include_rmbg:
        nodes.append(
            {
                "id": 7,
                "type": "ImageRemoveBackground+",
                "pos": [1470, 140],
                "size": [240, 58],
                "inputs": [{"name": "image", "type": "IMAGE", "link": 9}],
                "outputs": [{"name": "IMAGE", "type": "IMAGE", "links": [10]}],
            }
        )
        nodes.append(
            {
                "id": 8,
                "type": "SaveImage",
                "pos": [1760, 120],
                "size": [315, 270],
                "inputs": [{"name": "images", "type": "IMAGE", "link": 10}],
                "widgets_values": ["watersort_asset_cutout"],
            }
        )
        links.append([9, 6, 0, 7, 0, "IMAGE"])
        links.append([10, 7, 0, 8, 0, "IMAGE"])
        last_node_id, last_link_id = 8, 10
    else:
        nodes.append(
            {
                "id": 7,
                "type": "SaveImage",
                "pos": [1480, 120],
                "size": [315, 270],
                "inputs": [{"name": "images", "type": "IMAGE", "link": 9}],
                "widgets_values": ["watersort_asset"],
            }
        )
        links.append([9, 6, 0, 7, 0, "IMAGE"])
        last_node_id, last_link_id = 7, 9

    return {
        "last_node_id": last_node_id,
        "last_link_id": last_link_id,
        "nodes": nodes,
        "links": links,
        "groups": [],
        "config": {},
        "extra": {
            "generator": "Water Sort AI Studio",
            "include_rmbg_custom_node": include_rmbg,
        },
        "version": 0.4,
    }
