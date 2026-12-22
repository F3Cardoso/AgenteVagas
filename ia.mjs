import {pipeline} from '@huggingface/transformers'
export const modelo = () => pipeline('feature-extraction','Xenova/paraphrase-multilingual-MiniLM-L12-v2',{dtype:'q8',cache_dir:'./modelos'})
