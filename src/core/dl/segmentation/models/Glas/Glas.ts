import { LayersModel } from "@tensorflow/tfjs";

import { Segmenter } from "../AbstractSegmenter/AbstractSegmenter";
import { segmentEach } from "../AbstractSegmenter/segmentEach";
import { preprocessGlas } from "./preprocessGlas";
import { predictGlas } from "./predictGlas";
import { loadGlas } from "./loadGlas";
import { CHANNEL_MODE } from "../../optionUtils";
import { OUTPUT_MODE } from "../consts";

import type { GraphModel } from "@tensorflow/tfjs";

import type { Token } from "core/dl/cancel";

import type { LoadCB } from "utils/types";

import type { SegmenterOptionValues } from "../../types";
import type { InferenceInput } from "../../../types";

/*
 * Gland Segmentation
 * Contest GitHub: http://github.com/twpkevin06222/Gland-Segmentation/tree/main
 * Kaggle dataset: https://www.kaggle.com/datasets/sani84/glasmiccai2015-gland-segmentation
 * Model GitHub: https://github.com/binli123/glas-tensorflow-deeplab
 * Contest paper: https://pubmed.ncbi.nlm.nih.gov/27614792/
 * Gland segmentation task with GlaS 2015 dataset using UNet model
 * Trained on images of Hematoxylin and Eosin (H&E) stained slides, consisting of a variety of histologic grades
 */
export class Glas extends Segmenter {
  constructor() {
    super({
      name: "GlandSegmentation",
      outputPolicy: { mode: OUTPUT_MODE.SINGLE, defaultKindName: "Glands" },
      channelPolicy: { mode: CHANNEL_MODE.FIXED, count: 3 },
    });
  }

  public async loadModel() {
    if (this._model) return;
    this._model = await loadGlas();
  }

  public async predict(
    items: InferenceInput[],
    cancelToken: Token,
    loadCb: LoadCB,
    _options?: SegmenterOptionValues,
    kindName?: string,
  ) {
    if (!this._model) {
      throw Error(`"${this.name}" Model not loaded`);
    }
    if (!kindName) {
      throw Error(`"${this.name}" requires an output kind name`);
    }

    if (this._model instanceof LayersModel) {
      throw Error(`"${this.name}" Model must a Graph, not Layers`);
    }

    const graphModel = this._model as GraphModel;
    loadCb(0, "1/2 Preprocessing images");
    const inferenceDataDims = items.map((item) => {
      const { height, width } = item.shape;
      return { height, width };
    });
    const inferenceDataset = preprocessGlas(items, 1);
    const infT = await inferenceDataset.toArray();
    loadCb(100, "1/2 Preprocessing images");

    // imTensor disposed in `predictGlas`
    return segmentEach(
      infT,
      (imTensor, idx) =>
        predictGlas(graphModel, imTensor, kindName, inferenceDataDims[idx]),
      { cancelToken, loadCb, labelPrefix: "2/2 " },
    );
  }

  public override dispose() {
    super.dispose();
  }
}
